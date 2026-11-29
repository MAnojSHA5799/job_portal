'use server';

import fs from 'fs';
import path from 'path';

export async function uploadMedia(formData: FormData) {
  try {
    const file = formData.get('file') as File;
    const bucket = (formData.get('bucket') as string) || 'banners';
    const folder = (formData.get('folder') as string) || '';
    
    if (!file) throw new Error('No file provided');

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const originalName = file.name || 'media.png';
    const fileExt = originalName.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'png';
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
    
    const subPath = folder ? `${bucket}/${folder}` : bucket;
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', subPath);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, buffer);

    const publicUrl = `/uploads/${subPath}/${fileName}`;
    return { success: true, url: publicUrl };
  } catch (error: any) {
    console.error('Server Upload error:', error);
    return { success: false, error: error.message };
  }
}

