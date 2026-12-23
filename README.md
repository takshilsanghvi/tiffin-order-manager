# Tiffin Order Manager

**A meal-ordering and delivery dashboard for a neighborhood tiffin service.**

Customers choose meals, dietary preferences and delivery details. Operators manage the daily menu, track orders across Jersey City and New York City, record payments and prepare delivery routes.

Built with **React · TypeScript · Vite · Firebase Authentication · Cloud Firestore**.

## The problem

A small meal service needs to keep customer requests, menu changes, delivery stops and outstanding payments organized. This prototype brings those workflows into one application with live Firestore updates.

## What I built

| Customer workflow | Operator workflow |
| --- | --- |
| View the daily menu and prices | Edit menu items, prices and menu image |
| Choose full tiffin or single-sabzi meals | View current orders and order history |
| Select Regular, Jain or Swaminarayan preferences | Group pending deliveries by delivery zone |
| Add quantities and customization requests | Open delivery routes in Google Maps |
| Save delivery details in the browser | Mark deliveries and open WhatsApp or SMS messages |
| Submit orders and view outstanding balances | Record received payments and export order data as CSV |

Payment status is maintained as an operational record. Customer payments are settled outside the app.

## Architecture

```mermaid
flowchart LR
    Customer[Customer view] --> React[React and TypeScript app]
    Operator[Operator view] --> React
    React --> Auth[Firebase anonymous sign-in]
    React <--> Store[Firestore menus and orders]
    React --> Browser[Saved customer details in localStorage]
    React --> Maps[Google Maps route links]
    React --> Messages[WhatsApp and SMS links]
    React --> CSV[CSV export]
```

Firestore snapshot listeners refresh menus and orders when records change. Batched writes update outstanding payment records together.

## Run locally

Use a current Node.js LTS release and a separate Firebase development project containing synthetic customer data.

```sh
git clone https://github.com/takshilsanghvi/tiffin-order-manager.git
cd tiffin-order-manager
npm install
cp .env.example .env
```

Before running the app:

1. Register a Firebase web application in your own development project.
2. Fill the `VITE_FIREBASE_*` entries in your ignored local `.env` with that project's web configuration. Restart Vite after changes.
3. Enable anonymous sign-in and create a Firestore database.
4. Configure Firestore security rules for your development environment. The repository currently contains the client application, and the deployed rules require separate setup and review.

```sh
npm run dev
```

Open the local URL printed by Vite. The menu view provides initial sample values when the daily-menu document is absent.

To produce and inspect a build:

```sh
npm run build
npm run preview
```

## Data model

Records are stored beneath `artifacts/tiffin-service-main/public/data`.

| Record | Contents |
| --- | --- |
| `daily_menu/today` | Fixed items, vegetable options, prices, date and image URL |
| `orders/{id}` | Customer details, zone, meal selections, total, timestamp, delivery status and payment status |

Customer details also persist in the browser's local storage to simplify repeat ordering.

## Explore the code

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | Firebase setup, typed data models, customer and operator workflows |
| `src/main.tsx` | React application entry point |
| `src/index.css` | Global styling |
| `index.html` | Page shell and Tailwind CDN loading |
| `vite.config.ts` | Development and build configuration |

## Project status

This is a functional workflow prototype. The operator screen uses a client-side demonstration PIN and anonymous Firebase sessions. Production access control requires administrator identity and enforced Firestore rules before handling real customer records.

Follow-up engineering work includes splitting the main component into smaller modules, automated workflow tests, build-time styling and stronger input validation. Live Firebase workflows depend on the configured project's rules and services.

## Configuration and access controls

Firebase web configuration is embedded in the browser build. Keep service-account keys and other server credentials outside this frontend. Database access must be enforced by deployed Firestore rules. The operator PIN is a UI demonstration gate and production administrator access requires server-enforced authorization. Review your Google Cloud API key restrictions and Firebase rules before using real records. Earlier commits contain the original Firebase web configuration.
