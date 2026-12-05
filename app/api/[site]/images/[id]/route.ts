import { NextRequest, NextResponse } from 'next/server';
import { Filter, GridFSBucket, ObjectId } from 'mongodb';
import { verifyDatabaseRequest } from '../../../../../lib/auth';
import { getSiteDb, isSupportedSite, siteDatabaseUnavailableResponse } from '../../../../../lib/site';

function notFound(message = 'Not found') {
  return new NextResponse(JSON.stringify({ message }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

function badRequest(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

function resolveObjectId(id: string) {
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

function buildImageFilter(id: string): Filter<any> {
  const objectId = resolveObjectId(id);
  if (objectId) {
    return { $or: [{ _id: objectId }, { _id: id }] } as Filter<any>;
  }
  return { _id: id } as Filter<any>;
}

function buildContentBuffer(data: any): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (data?.buffer) return Buffer.from(data.buffer);
  return Buffer.from(data);
}

function resolveRedirectUrl(request: NextRequest, src: string): string | null {
  const trimmedSrc = src.trim();
  if (!trimmedSrc) return null;
  
  try {
    const redirectUrl = new URL(trimmedSrc, request.url).href;
    const appOrigin = request.nextUrl.origin;
    const redirectOrigin = new URL(redirectUrl).origin;
    
    // Security: Only allow same-domain redirects to prevent open redirect attacks
    // This prevents attackers from using the image endpoint for phishing
    if (redirectOrigin !== appOrigin) {
      return null;  // Reject cross-domain redirects
    }
    
    return redirectUrl;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ site: string; id: string }> }) {
  const { site, id } = await context.params;
  if (!isSupportedSite(site)) {
    return notFound('Website not found');
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const db = await getSiteDb(site);
  const filter = buildImageFilter(id);
  const document = await db.collection('images').findOne(filter);
  if (!document) {
    return notFound('Image not found');
  }

  if (typeof document.src === 'string' && document.src.trim() !== '') {
    const redirectUrl = resolveRedirectUrl(request, document.src);
    if (redirectUrl) {
      return NextResponse.redirect(redirectUrl);
    }
  }

  if (document.data) {
    const buffer = buildContentBuffer(document.data);
    return new NextResponse(buffer, {
      headers: { 'Content-Type': document.contentType || 'application/octet-stream' },
    });
  }

  if (document.fileId) {
    const fileId = resolveObjectId(String(document.fileId));
    if (fileId) {
      const bucket = new GridFSBucket(await getSiteDb(site), { bucketName: 'images' });
      const stream = bucket.openDownloadStream(fileId);
      return new NextResponse(stream as unknown as BodyInit, {
        headers: { 'Content-Type': document.contentType || 'application/octet-stream' },
      });
    }
  }

  return notFound('Image data not available.');
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ site: string; id: string }> }) {
  const { site, id } = await context.params;
  if (!isSupportedSite(site)) {
    return new NextResponse(JSON.stringify({ message: 'Website not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const filter = buildImageFilter(id);
  const db = await getSiteDb(site);
  const result = await db.collection('images').deleteOne(filter);
  if (result.deletedCount === 0) {
    return new NextResponse(JSON.stringify({ message: 'Image not found.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ site: string; id: string }> }) {
  const { site, id } = await context.params;
  if (!isSupportedSite(site)) {
    return new NextResponse(JSON.stringify({ message: 'Website not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return badRequest('Invalid request body.');
  }

  const file = formData.get('image');
  const filename = String(formData.get('filename') ?? '').trim();
  const label = String(formData.get('label') ?? '').trim();

  const db = await getSiteDb(site);
  const filter = buildImageFilter(id);
  const update: Record<string, any> = { updatedAt: new Date() };

  if (file instanceof File && file.size > 0) {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    update.filename = file.name || filename || 'image';
    update.contentType = file.type || 'application/octet-stream';
    update.data = buffer;
    if (label) update.label = label;
  } else if (filename || label) {
    if (filename) update.filename = filename;
    if (label) update.label = label;
  } else {
    return badRequest('No replacement image, filename or related name provided.');
  }

  const result = await db.collection('images').findOneAndUpdate(filter, { $set: update }, { returnDocument: 'after' });
  if (!result || !result.value) {
    return new NextResponse(JSON.stringify({ message: 'Image not found.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }

  const updatedImage = result.value;
  return NextResponse.json({ ok: true, item: { _id: String(updatedImage._id), filename: updatedImage.filename, label: updatedImage.label, contentType: updatedImage.contentType } });
}
