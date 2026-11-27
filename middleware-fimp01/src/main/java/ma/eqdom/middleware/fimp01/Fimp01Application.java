package ma.eqdom.middleware.fimp01;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * Middleware EQDOM – flux FIMP-01 « Intégration des impayés » (Infocentre → Hub de paiement).
 * Middleware passe-plat : extraction, mapping, transcodification, contrôles oui/non, livraison, supervision.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class Fimp01Application {
    public static void main(String[] args) {
        System.exit(SpringApplication.exit(SpringApplication.run(Fimp01Application.class, args)));
    }
}
