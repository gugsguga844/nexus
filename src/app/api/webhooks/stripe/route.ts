import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { addCreditsToUser } from '@/lib/credits';

/**
 * POST /api/webhooks/stripe
 *
 * Handles Stripe webhook events.
 * On successful payment, adds credits to the user's profile.
 *
 * Required env vars:
 *   STRIPE_SECRET_KEY
 *   STRIPE_WEBHOOK_SECRET
 *   SUPABASE_SERVICE_ROLE_KEY
 */
export async function POST(request: NextRequest) {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!stripeKey || !webhookSecret) {
        return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
    }

    const stripe = new Stripe(stripeKey);
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
        return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
        console.error('Webhook signature verification failed:', err);
        return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;

        const userId = session.metadata?.userId;
        const creditsToAdd = parseInt(session.metadata?.creditsToAdd || '0', 10);

        if (!userId || creditsToAdd <= 0) {
            console.error('Missing metadata in checkout session:', session.id);
            return NextResponse.json({ error: 'Missing metadata' }, { status: 400 });
        }

        try {
            const creditResult = await addCreditsToUser(userId, creditsToAdd, 'stripe_checkout', {
                checkoutSessionId: session.id,
                packageId: session.metadata?.packageId ?? null,
            });

            if (!creditResult.ok) {
                return NextResponse.json({ error: creditResult.error }, { status: 500 });
            }

            console.log(`✅ Added ${creditsToAdd} credits to user ${userId}. New balance: ${creditResult.creditsRemaining}`);
        } catch (err) {
            console.error('Webhook processing error:', err);
            return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
        }
    }

    return NextResponse.json({ received: true });
}
