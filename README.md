# PixelDine

PixelDine is a PHP and SQLite restaurant ordering system. Guests scan a table-specific QR code to view the menu and Wi-Fi, place an order, track its kitchen status and estimated wait, and reopen an itemized bill with a private bill QR. Staff sign in with individual accounts and role-specific access.

## Requirements

- PHP 8.0 or newer
- PHP extensions `pdo_sqlite` and `sqlite3`
- HTTPS for internet deployment (strongly recommended for a restaurant network too)

The database is created automatically in the private `.pixeldine-data` folder on the first request. Set the `PIXELDINE_DATA_DIR` environment variable to a folder outside the web root for a hosted installation. Existing `restaurant.sqlite` databases from the first prototype are moved into private storage and migrated to add staff accounts and secure bill tokens. Back up the database before upgrading a live installation.

## Start locally

Open PowerShell in the project folder:

```powershell
php -S 127.0.0.1:8000 router.php
```

Then browse to [http://127.0.0.1:8000](http://127.0.0.1:8000). On the first visit, create your admin account. Use a unique password of at least 12 characters. There are no default staff credentials.

Run the guest ordering regression check from the project folder with `node tests/guest-order-smoke.js`.

For devices on the restaurant Wi-Fi during local development, run the PHP site from a computer on the same network and open it using that computer's LAN IP or a local DNS name. The configured production QR address remains `https://webypixels.online/rms/`; change the `pixeldine-base-url` meta tag in `index.php` if the production domain or folder changes.

## Staff accounts and permissions

An admin opens **Manage → Staff accounts** to create a separate username and password for each person, assign a role, disable access, or reset a password. Passwords are stored as password hashes. Sign-in attempts are rate-limited, and the last active admin cannot disable or demote their own account.

- **Admin:** full access, including staff account management and Wi-Fi settings.
- **Manager:** dashboard, kitchen, menu, tables, and inventory.
- **Kitchen:** kitchen order queue and preparation status updates.
- **Service / cashier:** order and bill dashboard; records cash payments.

Staff sessions use HTTP-only, SameSite cookies and CSRF tokens. Guest menu and ordering access remain public through the table QR codes. Admin and staff API permissions are enforced by PHP, not only hidden in the interface.

## Day-to-day operations

- **Manage → Table QR codes:** add and label tables, preview and print each table's QR. Removing a table is blocked while it has an active order or unpaid bill.
- **Manage → Menu & Wi-Fi:** add dishes, update prices and availability, and configure guest Wi-Fi. Menu recipes use JSON ingredient amounts per serving, such as `{"Chicken":0.2,"Greens":0.05}`. Use ingredient names as they appear in inventory.
- **Manage → Inventory:** add ingredients, set low-stock thresholds, and record restocks. Recipe amounts are deducted once when kitchen staff start preparing an order.
- **Manage → Payment setup:** set optional tax and service-fee rates, and provide guest-facing bank/wallet transfer details.
- **Kitchen:** new guest orders appear on the kitchen screen. Staff can move an order through New, Preparing, Ready, and Served. Open screens refresh about every 15 seconds.
- **Bills:** guests can scan the bill QR, see the total and request cash payment. Service staff or a manager/admin records cash after collecting it.
- **Reports:** review date-range sales and orders, see paid and outstanding totals, and export the order list to CSV.

The starting menu, tables, and inventory are sample data inserted only when those tables are empty. Replace them with the restaurant's real menu, table labels, ingredient units, Wi-Fi details, and recipes before service. The default Wi-Fi password is a setup placeholder; change it before service. The currency is currently PKR.

## Online payments

Cash requests and staff cash reconciliation work. For bank or wallet transfers, guests see the merchant details entered in **Manage → Payment setup**, submit a transfer reference, and staff verify the transfer in the merchant account before marking the bill paid. This manual transfer workflow works without a specific gateway. Automatic checkout and payment confirmation require choosing a provider and adding server-side merchant credentials; never mark a bill paid based only on a browser redirect. Store provider secrets outside the public web root or in environment variables.

## Deployment and backups

For the cPanel install, upload the app into the folder mapped to `https://webypixels.online/rms/`. Table and bill QR codes are configured to use that HTTPS address, including the `/rms/` path, even if you preview them from localhost. Generate and print the final QR cards after the site is live.

Each table QR also carries a random server-validated token bound to that table. Editing the `table` number in its URL cannot move an order or waiter request to another table. **Manage → Table QR codes → Regenerate QR** replaces a table's token and invalidates its old card, so print a replacement whenever you regenerate one.

- Select PHP 8.0 or newer and enable `pdo_sqlite` and `sqlite3` in cPanel's PHP extensions.
- Keep the hidden `.htaccess` files when uploading. The root rules redirect this domain to HTTPS, disable directory listings, and block the database, tests, and development files. `.pixeldine-data/.htaccess` denies web access to the database folder.
- Give PHP write access to `.pixeldine-data` and `uploads/menu`. The app stores its SQLite database in the first folder and uploaded dish images in the second.
- Enable AutoSSL/SSL for `webypixels.online`; if cPanel's PHP handler does not honor the included HTTPS redirect, enable **Force HTTPS Redirect** in cPanel.
- Back up `.pixeldine-data/restaurant.sqlite` privately. Do not share or expose the database file; it contains accounts and order data. For a fresh installation, leave the local database out so the server initializes its own data.

Restrict folder permissions and back up the database daily. The PHP development server is for local setup only, not a production restaurant service.
