import { NextResponse } from 'next/server';
import { adminFirestore } from '@/lib/firebaseAdmin';
import { createContactNotification } from '@/lib/notificationHelper';
import nodemailer from 'nodemailer';

const createTransport = (host: string, port: string, user: string, pass: string, allowSelfSigned: boolean) =>
  nodemailer.createTransport({
    host,
    port: Number(port),
    secure: process.env.SMTP_SECURE === 'true',
    tls: {
      rejectUnauthorized: !allowSelfSigned ? true : false,
    },
    auth: {
      user,
      pass,
    },
  });

export async function POST(req: Request) {
  try {
    if (!adminFirestore) {
      return NextResponse.json({ error: 'Server not configured' }, { status: 500 });
    }

    const body = await req.json().catch(() => null);
    const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
    const name = text(body?.name, 120);
    const email = text(body?.email, 200).toLowerCase();
    const phone = text(body?.phone, 40);
    const subject = text(body?.subject, 200);
    const message = text(body?.message, 5000);

    if (!name || !email || !message) {
      return NextResponse.json({ error: 'Name, email, and message are required.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const docRef = await adminFirestore.collection('contactMessages').add({
      name,
      email,
      phone,
      subject,
      message,
      submittedAt: new Date().toISOString(),
      read: false,
    });

    // The message is saved at this point: notification and email problems must not turn it into an error for the customer.
    try {
      await createContactNotification(name, email, subject || 'No subject');
    } catch (notifyError) {
      console.error('Contact notification failed:', notifyError);
    }

    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] as string);

    // Send email notification
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const fromAddress = process.env.EMAIL_FROM || smtpUser;
    const adminEmail = process.env.ADMIN_EMAIL || 'ahdigitizing@gmail.com';

    if (smtpHost && smtpPort && smtpUser && smtpPass && fromAddress) {
      const allowSelfSigned = process.env.SMTP_ALLOW_SELF_SIGNED_CERTS === 'true';

      const sendMessage = async (allowRelaxedTls: boolean) => {
        const transport = createTransport(smtpHost, smtpPort, smtpUser, smtpPass, allowRelaxedTls);

        // Send email to admin with CC
        await transport.sendMail({
          from: fromAddress,
          to: adminEmail,
          cc: 'ahdigitizing@gmail.com',
          subject: `New Contact Form Submission: ${subject || 'No subject'}`,
          text: `
New contact form submission received:

Name: ${name}
Email: ${email}
Phone: ${phone || 'Not provided'}
Subject: ${subject || 'No subject'}

Message:
${message}
          `,
          html: `
<h2>New Contact Form Submission</h2>
<p><strong>Name:</strong> ${escapeHtml(name)}</p>
<p><strong>Email:</strong> ${escapeHtml(email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(phone || 'Not provided')}</p>
<p><strong>Subject:</strong> ${escapeHtml(subject || 'No subject')}</p>
<p><strong>Message:</strong></p>
<p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
          `,
        });
      };

      try {
        try {
          await sendMessage(allowSelfSigned);
        } catch (mailError: unknown) {
          const errorText = mailError instanceof Error ? mailError.message : '';
          if (!errorText.toLowerCase().includes('self-signed certificate')) {
            throw mailError;
          }
          await sendMessage(true);
        }
      } catch (mailError) {
        console.error('Contact email notification failed:', mailError);
      }
    }

    return NextResponse.json({ ok: true, id: docRef.id });
  } catch (error: unknown) {
    // eslint-disable-next-line no-console
    console.error('Contact form error:', error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json({ error: errorMessage || 'Failed to submit contact form.' }, { status: 500 });
  }
}

