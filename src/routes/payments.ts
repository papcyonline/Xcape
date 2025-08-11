// src/routes/payments.ts - FIXED VERSION
import { Router } from 'express';
import Stripe from 'stripe';
import { supabase } from '../config/database';
import { authenticateUser } from '../middleware/auth';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const router = Router();

// All routes require authentication
router.use(authenticateUser);

// Stripe Price IDs - replace with your actual Stripe price IDs
const PRICE_IDS = {
  starter: 'price_starter_monthly',
  professional: 'price_professional_monthly', 
  enterprise: 'price_enterprise_monthly',
  starter_yearly: 'price_starter_yearly',
  professional_yearly: 'price_professional_yearly',
  enterprise_yearly: 'price_enterprise_yearly'
};

// Create checkout session
router.post('/create-checkout-session', async (req, res) => {
  try {
    const { priceId, planName, successUrl, cancelUrl } = req.body;
    
    if (!req.user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;

    // Get user email
    const { data: userData, error } = await supabase
      .from('users')
      .select('email')
      .eq('id', userId)
      .single();

    if (error || !userData) {
      return res.status(400).json({ error: 'User not found' });
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      customer_email: userData.email,
      client_reference_id: userId,
      metadata: {
        userId: userId,
        planName: planName,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: {
        metadata: {
          userId: userId,
        },
      },
    });

    res.json({ sessionId: session.id, url: session.url });
  } catch (error: any) {
    console.error('Checkout session creation failed:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create customer portal session
router.post('/create-portal-session', async (req, res) => {
  try {
    const { returnUrl } = req.body;
    
    if (!req.user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;

    // Get user's Stripe customer ID
    const { data: userData, error } = await supabase
      .from('users')
      .select('stripe_customer_id')
      .eq('id', userId)
      .single();

    if (error || !userData?.stripe_customer_id) {
      return res.status(400).json({ error: 'No subscription found' });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: userData.stripe_customer_id,
      return_url: returnUrl,
    });

    res.json({ url: session.url });
  } catch (error: any) {
    console.error('Portal session creation failed:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get current subscription
router.get('/subscription', async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'User not authenticated' });
    }
    
    const userId = req.user.id;

    const { data: userData, error } = await supabase
      .from('users')
      .select('stripe_customer_id, stripe_subscription_id, subscription_plan')
      .eq('id', userId)
      .single();

    if (error) {
      return res.status(400).json({ error: 'User not found' });
    }

    if (!userData.stripe_subscription_id) {
      return res.json({ 
        plan: 'free',
        status: 'active',
        cancelAtPeriodEnd: false 
      });
    }

    const subscription = await stripe.subscriptions.retrieve(userData.stripe_subscription_id);

    res.json({
      plan: userData.subscription_plan,
      status: subscription.status,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      currentPeriodEnd: (subscription as any).current_period_end,
      currentPeriodStart: (subscription as any).current_period_start,
    });
  } catch (error: any) {
    console.error('Get subscription failed:', error);
    res.status(500).json({ error: error.message });
  }
});

// Webhook endpoint (no auth required)
router.post('/webhook', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig!, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object);
        break;
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await handleSubscriptionChange(event.data.object);
        break;
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook handler failed:', error);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

async function handleCheckoutCompleted(session: any) {
  const userId = session.metadata?.userId;
  const customerId = session.customer;
  const subscriptionId = session.subscription;
  const planName = session.metadata?.planName;

  if (!userId) {
    console.error('No userId in checkout session metadata');
    return;
  }

  // Update user with Stripe IDs and plan
  await supabase
    .from('users')
    .update({
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId,
      subscription_plan: planName,
      leads_quota: getPlanQuota(planName),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  console.log(`✅ User ${userId} upgraded to ${planName}`);
}

async function handlePaymentSucceeded(invoice: any) {
  // Handle successful payment
  console.log('✅ Payment succeeded:', invoice.id);
}

async function handleSubscriptionChange(subscription: any) {
  const customerId = subscription.customer;
  
  // Find user by customer ID
  const { data: userData } = await supabase
    .from('users')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (!userData) return;

  if (subscription.status === 'canceled') {
    // Downgrade to free plan
    await supabase
      .from('users')
      .update({
        subscription_plan: 'free',
        leads_quota: 100,
        stripe_subscription_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userData.id);
  }
}

function getPlanQuota(planName: string): number {
  const quotas: { [key: string]: number } = {
    free: 100,
    starter: 1000,
    professional: 5000,
    enterprise: 20000,
  };
  return quotas[planName] || 100;
}

export default router;