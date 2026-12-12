import { config } from './config';
import { creerApp } from './app';

creerApp().listen(config.port, () => {
  console.log(`GustoSys API prête sur http://localhost:${config.port}`);
});
