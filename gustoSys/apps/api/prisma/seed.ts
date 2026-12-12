/** Point d'entrée en ligne de commande du jeu de démonstration (`npm run db:seed`). */
import { prismaBrut } from '../src/db';
import { seederDemo } from '../src/seed/demo';

seederDemo()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prismaBrut.$disconnect());
