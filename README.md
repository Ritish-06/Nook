# Nook — Little things, well made

A responsive, full-stack homewares storefront for a learning project. It includes an informative catalog, search and product discovery tools, browser-saved favorites and cart, validated mock checkout, server-side promotion and inventory checks, persisted orders, and order lookup.

## Run locally

Requirements: Node.js 18 or newer. No external npm packages are required.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT` to use another port. Product details and starting inventory live in `data/products.json`. Orders are written to `data/orders.json`, which is ignored by Git and blocked from static web access.

## Shopping features

- Search products by name, category, description, and material.
- Explore guided edits for slow mornings, comfortable evenings, and thoughtful gifts; each one opens a relevant catalog category.
- Filter by category, maximum price, stock availability, or saved items; sort by price, rating, or name.
- Open product details for highlights, materials, color, dimensions, care instructions, ratings, availability, and shipping/returns information.
- Read the material guide for quick context on stoneware, linen, and solid wood.
- Save favorites and keep a cart across visits in the same browser.
- Change quantities, remove items, see shipping progress, and apply `NOOK10`, `SAVE15`, or `LITTLE5` promo codes.
- Checkout validates delivery details and rechecks stock and prices on the server. Orders reduce inventory.
- Find an order from the header using the order number and email used at checkout.

## Customer flow and demo policy

Shipping is $8 for carts under $100 and complimentary at $100. Expected delivery is shown as 3–5 business days. These are demo policies, not a real delivery service. Checkout is mock only: no card details are requested and no payment is taken.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Server health |
| GET | `/api/products` | List/search/filter catalog (`q`, `category`, `maxPrice`, `inStock`) |
| GET | `/api/products/:id` | Product details and current stock |
| GET | `/api/promotions/:code` | Validate a demo promotion code |
| POST | `/api/orders` | Validate and create a mock order |
| POST | `/api/orders/lookup` | Find an order using order number and checkout email |
| GET | `/api/orders/:id` | Retrieve an order by its UUID |

Order creation accepts `name`, `email`, `address`, `city`, `postal`, `items` (`[{ "id": "ceramic-mug", "quantity": 2 }]`), and optional `promoCode`. The server ignores browser prices, calculates discounts and shipping from trusted data, checks stock, decrements inventory, and persists the order.

## Project map

- `server.js` — Node HTTP server, static files, API validation, order and inventory logic
- `index.html`, `styles.css`, `app.js` — storefront UI and browser interactions
- `data/products.json` — catalog and starting stock
- `data/orders.json` — locally generated demo orders (not committed or publicly served)

## Scope and limitations

- This is a learning MVP, not a production commerce system. It has no real payments, accounts, tax calculation, transactional database, or shipping integrations.
- JSON persistence is suitable for local demos only and is not safe for multiple server instances or heavy concurrent use.
- Checkout details are stored in plain text in the local order file. Use fictional details and do not deploy this demo publicly.
- Product photos and web fonts load from Unsplash and Google Fonts and need an internet connection.
- Product ratings and review counts are sample storefront content.
- The newsletter is a UI demo and does not subscribe email addresses.

## Manual review ideas

- Try a no-result search, each category, the price filter, stock-only, saved items, and each sort mode.
- Save a product, reload, add it to the bag, change quantities, and remove it.
- Apply a valid and invalid promo code; inspect the server-calculated discount and total.
- Submit invalid checkout details; place a valid order; check that stock decreases and the order can be found using its number and email.
- Attempt to order more units than remain and inspect the server response.
