# SOCIETY-PAY-BE Project Structure

Based on the project dependencies and configuration files, here is the overview of the backend application's structure:

```text
SOCIETY-PAY-BE/
├── src/                    # Source code directory
│   └── server.ts           # Main application entry point (runs Hono server)
├── prisma/                 # Database ORM directory (Prisma)
│   └── schema.prisma       # Database schema definition
├── node_modules/           # Installed npm dependencies
├── .env                    # Environment variables (secrets, DB URL, etc.)
├── package.json            # Project metadata and scripts
├── package-lock.json       # Dependency versions lockfile (if using npm)
└── tsconfig.json           # TypeScript compiler configuration
```

## Key Technologies
- **Runtime:** Node.js
- **Language:** TypeScript (`typescript`, `ts-node-dev`)
- **Web Framework:** Hono (`@hono/node-server`) & Express (for legacy compatibility or specific middlewares)
- **Database ORM:** Prisma (`@prisma/client`) with PostgreSQL (`pg`)
- **Authentication:** bcrypt & jsonwebtoken
- **Validation:** Zod
- **Environment:** dotenv