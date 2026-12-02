package ma.eqdom.middleware.console;

import ma.eqdom.middleware.moteur.RegistreFlux;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.nio.file.Path;

/** Registre des flux : définitions livrées + flux importés (répertoire configurable). */
@Configuration
public class ConsoleConfig {
    @Bean
    public RegistreFlux registreFlux(@Value("${middleware.flux.repertoire:flux-importes}") String repertoire) {
        return new RegistreFlux(Path.of(repertoire).toAbsolutePath());
    }
}
