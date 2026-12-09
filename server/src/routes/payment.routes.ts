import express, { Router } from "express";
import type Stripe from "stripe";
import { env } from "../config/env.js";
import { stripe, settleBooking } from "../services/payments.js";

const router = Router();

// The URL that Stripe calls automatically. The raw body is required (it has already been placed before express.json() in app.ts).
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (typeof signature !== "string") {
      res.status(400).send("Missing Stripe signature");
      return;
    }

    let stripeEvent: Stripe.Event;
    try {
      stripeEvent = stripe.webhooks.constructEvent(
        req.body,
        signature,
        env.stripe.webhookSecret
      );
    } catch {
      res.status(400).send("Invalid webhook signature");
      return;
    }

    if (
      stripeEvent.type === "checkout.session.completed" ||
      stripeEvent.type === "checkout.session.async_payment_succeeded" ||
      stripeEvent.type === "checkout.session.expired"
    ) {
      const session = stripeEvent.data.object as Stripe.Checkout.Session;
      const bookingId = Number(session.metadata?.bookingId);

      if (Number.isInteger(bookingId) && bookingId > 0) {
        // If it fails, Express returns a 500 response, and Stripe will send the request again later.
        await settleBooking(bookingId);
      }
    }

    res.json({ received: true });
  }
);

export default router;