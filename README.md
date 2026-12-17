# Fieldwork property & construction website

## Run it

Install Node.js, open a terminal in this folder, and run:

```sh
node server.js
```

Then visit [http://localhost:8080](http://localhost:8080). Keep the server running while using the site. Opening `index.html` directly or hosting only the static files will show the site but account creation and listing submissions need the server.

## Make it yours

Edit `config.js` to change the business name, email, phone, and sample properties. Replace the sample properties and `Example City` before publishing. Add or remove a sample property by copying or deleting an object in the `properties` list.

The owner section lets a visitor create an account or sign in, submit a property for sale, see their own submitted properties, and remove them. Accounts and listings are saved in `data.json` beside the server file. Passwords are stored as salted scrypt hashes; sessions use an HTTP-only cookie. Back up `data.json` to retain accounts and listings. The server keeps sessions in memory, so a server restart signs users out while preserving accounts and listings.

For a public launch, deploy the Node server behind HTTPS, set suitable backups and monitoring, and update the placeholder contact and listing details. This simple site does not verify owner identity or email, moderate listings, or process inquiries from a hosted form; the general contact form prepares an email in the visitor's email app. Review owner-submitted listings before relying on them as verified property information.

## Files

- `index.html` — page sections and forms
- `styles.css` — layout, color, and responsive styles
- `script.js` — property search/filter, account interactions, and listing UI
- `config.js` — business details and sample property content
- `server.js` — static web server, account endpoints, and listing persistence

Property and hero photographs load from Unsplash, and typefaces load from Google Fonts, so those visual assets need internet access. Replace image URLs with your own hosted images when ready.
