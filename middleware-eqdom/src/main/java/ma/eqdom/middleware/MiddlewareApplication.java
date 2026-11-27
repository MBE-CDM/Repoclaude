package ma.eqdom.middleware;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * Middleware EQDOM : moteur de flux générique (un flux = une fiche unitaire décrite en YAML), console de test
 * des flux, et job de production FIMP-01. Middleware passe-plat : contrôles techniques, mapping, transcodification,
 * livraison, supervision – aucune règle de gestion métier.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class MiddlewareApplication {
    public static void main(String[] args) {
        var ctx = SpringApplication.run(MiddlewareApplication.class, args);
        // Profils « console » et « service » : serveur web, le processus reste actif.
        if (ctx instanceof org.springframework.boot.web.context.WebServerApplicationContext) return;
        // Batch lancé par l'ordonnanceur : une exécution = un processus, code de sortie = code d'erreur.
        System.exit(SpringApplication.exit(ctx));
    }
}
