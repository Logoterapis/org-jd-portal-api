# Org JD Portal API

Backend REST API Node.js + Express untuk schema `mariadb-schema.sql`.

## Setup Lokal

```bash
npm install
cp .env.example .env
npm run db:reset
npm run seed:admin
npm run dev
```

`npm run db:reset` menjalankan file `mariadb-schema.sql` dan akan drop ulang tabel sesuai isi schema. Jangan jalankan di database produksi yang sudah berisi data penting.

Admin default dari `.env.example`:

```text
username: admin
password: admin12345
```

## Deploy Railway

1. Buat service Node.js dari repo/folder ini.
2. Tambahkan service MariaDB/MySQL.
3. Set environment variable `DATABASE_URL` atau `MYSQL_URL` memakai connection string database Railway.
4. Railway akan menyediakan `PORT`; aplikasi sudah membaca `process.env.PORT`.
5. Start command: `npm start`.
6. Jalankan schema dan seed admin dari Railway shell bila dibutuhkan:

```bash
npm run db:reset
npm run seed:admin
```

## Auth

Login:

```http
POST /api/auth/login
```

Body:

```json
{
  "username": "admin",
  "password": "admin12345"
}
```

Gunakan response `data.token` sebagai Bearer token:

```http
Authorization: Bearer <token>
```

Operasi `GET` pada resource umum boleh untuk user login. Semua operasi tulis (`POST`, `PUT`, `PATCH`, `DELETE`) membutuhkan role `admin`. Resource `users`, `sessions`, dan `audit_logs` hanya untuk admin.

## Endpoint

Health:

```http
GET /api/health
```

Auth:

```http
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
POST /api/auth/logout
```

CRUD pattern:

```http
GET    /api/:resource
POST   /api/:resource
GET    /api/:resource/:id
PUT    /api/:resource/:id
PATCH  /api/:resource/:id
DELETE /api/:resource/:id
```

Resource yang tersedia:

```text
users
sessions
positions
job_descriptions
document_controls
employee_assignments
movement_history
position_versions
approval_workflows
audit_logs
```

Query list:

```http
GET /api/positions?limit=50&offset=0&q=HR&sort=nama_jabatan&order=ASC
```

Selain `q`, query berdasarkan nama kolom juga bisa dipakai untuk filter persis:

```http
GET /api/positions?departemen=Human%20Resources&status=active
```

## Postman

Import collection:

```text
postman/org-jd-portal.postman_collection.json
```

Ubah variable `baseUrl` sesuai server lokal atau URL Railway. Request `Auth / Login Admin` otomatis menyimpan token ke variable `token`.
