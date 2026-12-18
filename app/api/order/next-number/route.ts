import { NextResponse } from 'next/server';
import { adminFirestore } from '@/lib/firebaseAdmin';

// Shop checkout is public, and customers cannot read the orders collection,
// so the order number is generated here with the Admin SDK.
export async function POST() {
  try {
    if (!adminFirestore) {
      return NextResponse.json({ error: 'Firebase Admin SDK is not configured.' }, { status: 500 });
    }

    const db = adminFirestore;
    const sequenceRef = db.collection('metadata').doc('orderSequence');
    const nextValue = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(sequenceRef);
      let currentValue = snapshot.exists ? Number(snapshot.data()?.value) || 0 : 0;

      // First order ever (no counter yet): continue after the highest existing order number.
      if (!snapshot.exists) {
        const existingOrders = await transaction.get(db.collection('orders'));
        const numbers = existingOrders.docs
          .map((order) => Number(order.data().orderNo))
          .filter((value) => Number.isInteger(value) && value > 0);
        currentValue = Math.max(existingOrders.size, ...numbers, 0);
      }

      const value = currentValue + 1;
      transaction.set(sequenceRef, { value }, { merge: true });
      return value;
    });

    return NextResponse.json({ orderNumber: String(nextValue).padStart(5, '0') });
  } catch (error) {
    console.error('Order number generation failed:', error);
    return NextResponse.json({ error: 'Unable to generate order number.' }, { status: 500 });
  }
}
