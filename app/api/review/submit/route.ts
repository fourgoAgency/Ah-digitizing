import { NextResponse } from 'next/server';
import { adminFirestore } from '@/lib/firebaseAdmin';
import { createReviewNotification } from '@/lib/notificationHelper';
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
    const country = text(body?.country, 80);
    const countryName = text(body?.countryName, 120) || country;
    const review = text(body?.review, 5000);

    if (!name || !email || !country || !review) {
      return NextResponse.json({ error: 'Name, email, country, and review are required.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const docRef = await adminFirestore.collection('reviews').add({
      name,
      email,
      country,
      countryName,
      review,
      submittedAt: new Date().toISOString(),
      approved: false,
    });

    // The review is saved at this point: notification and email problems must not turn it into an error for the customer.
    try {
      await createReviewNotification('AH Digitizing Service', 5);
    } catch (notifyError) {
      console.error('Review notification failed:', notifyError);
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
          subject: 'New Review Submitted',
          text: `
New review submitted:

Name: ${name}
Email: ${email}
Country: ${countryName}

Review:
${review}
          `,
          html: `
<h2>New Review Submitted</h2>
<p><strong>Name:</strong> ${escapeHtml(name)}</p>
<p><strong>Email:</strong> ${escapeHtml(email)}</p>
<p><strong>Country:</strong> ${escapeHtml(countryName)}</p>
<p><strong>Review:</strong></p>
<p>${escapeHtml(review).replace(/\n/g, '<br>')}</p>
          `,
        });
      };

      try {
        try {
          await sendMessage(allowSelfSigned);
        } catch (mailError: unknown) {
          const message = mailError instanceof Error ? mailError.message : '';
          if (!message.toLowerCase().includes('self-signed certificate')) {
            throw mailError;
          }
          await sendMessage(true);
        }
      } catch (mailError) {
        console.error('Review email notification failed:', mailError);
      }
    }

    return NextResponse.json({ ok: true, id: docRef.id });
  } catch (error: unknown) {
    // eslint-disable-next-line no-console
    console.error('Review submission error:', error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json({ error: errorMessage || 'Failed to submit review.' }, { status: 500 });
  }
}