import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const bucket = (formData.get('bucket') as string) || 'images';
    const folder = (formData.get('folder') as string) || '';

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const originalName = file.name || 'file.bin';
    const cleanExt = originalName.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'png';
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${cleanExt}`;

    // Target folder structure: public/uploads/<bucket>/<folder>/<fileName>
    const subPath = folder ? `${bucket}/${folder}` : bucket;
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', subPath);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, buffer);

    // Public URL
    const publicUrl = `/uploads/${subPath}/${fileName}`;

    return NextResponse.json({
      success: true,
      url: publicUrl,
      fileName,
      path: `${subPath}/${fileName}`,
      bucket,
    });
  } catch (err: any) {
    console.error('File Upload Error:', err);
    return NextResponse.json({
      success: false,
      error: `Upload failed: ${err.message}`
    }, { status: 500 });
  }
}
