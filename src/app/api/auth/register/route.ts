import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { supabase } from '@/lib/supabase';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const fullName = formData.get('fullName') as string;
    const phone = formData.get('phone') as string;
    const location = formData.get('location') as string;
    const skills = formData.get('skills') as string;
    const experience = formData.get('experience') as string;
    const role = formData.get('role') as string;
    const resume = formData.get('resume') as File | null;

    if (!email || !password || !fullName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // 1. Check if user already exists
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (existingUser) {
      return NextResponse.json({ error: 'Email already registered' }, { status: 400 });
    }

    // 2. Upload Resume if exists
    let resumeUrl = null;
    if (resume && typeof resume === 'object' && 'arrayBuffer' in resume) {
      try {
        const cleanName = resume.name ? resume.name.replace(/[^a-zA-Z0-9.]/g, '_') : 'resume.pdf';
        const fileName = `${Date.now()}_${cleanName}`;
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'resumes');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }
        const bytes = await resume.arrayBuffer();
        fs.writeFileSync(path.join(uploadsDir, fileName), Buffer.from(bytes));
        resumeUrl = `/uploads/resumes/${fileName}`;
      } catch (uploadErr) {
        console.error('Failed to save resume locally:', uploadErr);
      }
    }

    // 3. Hash Password with Bcrypt
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4. Insert into public.users table
    const { error: insertError } = await supabase
      .from('users')
      .insert({
        email,
        full_name: fullName,
        password_hash: passwordHash,
        phone,
        location,
        skills,
        experience,
        resume_url: resumeUrl,
        role: role || ((email === 'admin@gmail.com' || email.endsWith('@admin.com')) ? 'admin' : 'user')
      });

    if (insertError) throw insertError;

    return NextResponse.json({ message: 'User registered successfully' }, { status: 201 });
  } catch (error: any) {
    console.error('Registration Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
