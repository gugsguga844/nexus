import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';

/**
 * POST /api/checkout
 *
 * Creates a Stripe Checkout Session for credit packages.
 * Uses PPP strategy: USD for default, BRL for pt-BR locale.
 *
 * Body: { packageId: 'starter' | 'pro', locale: 'en' | 'pt', userId: string }
 *
 * Required env vars:
 *   STRIPE_SECRET_KEY
 *   NEXT_PUBLIC_APP_URL
 */

const PACKAGES = {
    starter: {
        credits: 50,
        prices: {
            usd: { amount: 990, currency: 'usd' as const, display: '$9.90' },
            brl: { amount: 990, currency: 'brl' as const, display: 'R$9,90' },
        },
        name: { en: 'Starter — 50 Credits', pt: 'Inicial — 50 Créditos' },
    },
    pro: {
        credits: 215,
        prices: {
            usd: { amount: 2990, currency: 'usd' as const, display: '$29.90' },
            brl: { amount: 2990, currency: 'brl' as const, display: 'R$29,90' },
        },
        name: { en: 'Pro — 215 Credits', pt: 'Pro — 215 Créditos' },
    },
};

export async function POST(request: NextRequest) {
    try {
        const { packageId, locale, userId } = await request.json();

        const stripeKey = process.env.STRIPE_SECRET_KEY;
        if (!stripeKey) {
            return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
        }

        const pkg = PACKAGES[packageId as keyof typeof PACKAGES];
        if (!pkg) {
            return NextResponse.json({ error: 'Invalid package' }, { status: 400 });
        }

        if (!userId) {
            return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
        }

        const stripe = new Stripe(stripeKey);

        // PPP: use BRL for Portuguese locale, USD for everything else
        const currencyKey = locale === 'pt' ? 'brl' : 'usd';
        const price = pkg.prices[currencyKey];
        const pkgName = pkg.name[locale === 'pt' ? 'pt' : 'en'];

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

        const session = await stripe.checkout.sessions.create({
            payment_method_types: currencyKey === 'brl' ? ['card', 'boleto'] : ['card'],
            line_items: [
                {
                    price_data: {
                        currency: price.currency,
                        product_data: {
                            name: pkgName,
                            description: `${pkg.credits} credits for NexusMap audio mapping`,
                        },
                        unit_amount: price.amount,
                    },
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: `${appUrl}/workspace/credits?session_id={CHECKOUT_SESSION_ID}&success=true`,
            cancel_url: `${appUrl}/workspace/credits?cancelled=true`,
            metadata: {
                userId,
                packageId,
                creditsToAdd: String(pkg.credits),
            },
        });

        return NextResponse.json({ url: session.url });
    } catch (error) {
        console.error('Checkout error:', error);
        return NextResponse.json({ error: 'Checkout failed' }, { status: 500 });
    }
}
