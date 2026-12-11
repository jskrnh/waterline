# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The owner and a few other people, using it for their own money. They open it on a phone (the Android app is a Trusted Web Activity around wtrline.com) and on a desktop browser about equally. Every visit is one of four jobs: check today and the coming week, see whether and when the balance goes under, log spending or edit bills, and plan debt payoff and investing.

## Product Purpose
Waterline projects a bank balance day by day from recurring income, bills, one-offs and logged spending, and finds the lowest point and the first day it goes below zero. It grew out of the owner's budgeting spreadsheet. Success: the visitor knows in seconds whether they are safe, how much they can spend this week, and when they will be debt-free.

## Positioning
Most budget apps average by month. Waterline places every payment on the day it lands, so it shows the one date that matters, the lowest point, before it arrives. It never asks for a bank login.

## Operating Context
Used in short check-ins (morning, payday, before a purchase) and longer planning sessions (setting up bills, choosing a debt finish line). Data stays on the device unless the visitor signs in; signed-in plans sync through Supabase. Works offline as a PWA.

## Capabilities and Constraints
- Pages: Welcome, Overview (Today card, Spending money, income and bills, Simple/Advanced on phones), Forecast (chart, look-ahead slider up to 3 years, calendar, day-by-day list), Debt (with a Debt / Invest switch), Wealth (preview), What-if, Report.
- Single static HTML file plus app.js, no build step; Cloudflare Workers/Pages; strict CSP (self-hosted fonts, no third-party scripts).
- "Every 2 weeks" is always labelled "Bi-Weekly".
- Light and dark themes, with a manual toggle.
- Owner's answer: nothing about the current look must be kept; every feature and all data must survive.

## Brand Commitments
Name: Waterline (wtrline.com). Tagline: "Find the day you go under." The logo mark (a line dipping below a waterline) stays. Voice: plain, direct, second person, no hype.

## Evidence on Hand
The built-in sample plan (Try it with sample numbers) is the only demonstration data. No testimonials, user counts or press; do not invent any.

## Product Principles
1. The lowest point and today's position come first; everything else supports them.
2. Calm, not playful and not corporate: it should feel neither like a game nor like a bank.
3. Honest numbers: every figure traces to something the visitor entered.
4. Equal care on phone and desktop.
5. Private by default: no bank logins, no outside requests.

## Accessibility & Inclusion
WCAG 2 AA contrast in light and dark; respects reduced motion; every control keyboard-reachable with a visible focus ring.
