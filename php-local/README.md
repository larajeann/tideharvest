# Local VS Code + PHP & MySQL Setup Guide

This folder provides a drop-in **PHP 8.2+ & MySQL/MariaDB** backend alongside the React + Vite frontend so you can manage and extend the project smoothly inside VS Code.

## 1. Prerequisites
- **VS Code** with recommended extensions:
  - `bmewburn.vscode-intelephense-client` (PHP IntelliSense)
  - `xdebug.php-debug` (Step debugging)
  - `cweijan.vscode-mysql-client2` (Inspect MySQL tables inside VS Code)
  - `bradlc.vscode-tailwindcss` (Tailwind CSS autocomplete)
- **PHP 8.2+** with `pdo_mysql` and `mbstring` extensions enabled (via Homebrew, Laragon, XAMPP, or Docker).
- **MySQL 8.0+** or **MariaDB 10.6+**.
- **Node.js 20+** (for running the Vite frontend & Tailwind build).

## 2. Database Configuration
1. Start MySQL locally (e.g., `brew services start mysql` or XAMPP Control Panel).
2. Import the relational schema:
   ```bash
   mysql -u root -p < php-local/database/schema.sql
   ```
3. Set local database environment variables in your terminal or VS Code `launch.json`:
   ```bash
   export DB_HOST=127.0.0.1
   export DB_PORT=3306
   export DB_NAME=tide_and_harvest
   export DB_USER=root
   export DB_PASS=your_mysql_password
   ```

## 3. Running Locally in VS Code
1. **Start the PHP API Server** (Terminal 1):
   ```bash
   php -S localhost:8000 -t php-local
   ```
2. **Start the Vite Frontend** (Terminal 2) with `/api` proxied to PHP (`http://localhost:8000`):
   ```bash
   npm install
   npx vite --port 3000
   ```
   *(In `vite.config.ts`, add `server.proxy: { '/api': 'http://localhost:8000' }` when routing to the PHP backend.)*
