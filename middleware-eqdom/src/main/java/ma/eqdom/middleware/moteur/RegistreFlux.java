package ma.eqdom.middleware.moteur;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.dataformat.yaml.YAMLFactory;
import com.fasterxml.jackson.dataformat.yaml.YAMLGenerator;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Stream;

/**
 * Registre des flux : définitions livrées (classpath:flux/*.yml) + flux ajoutés par l'import de nouvelles fiches
 * (répertoire externe, un fichier &lt;CODE&gt;.yml par flux). Ajouter un flux = déposer un fichier, sans code.
 */
public class RegistreFlux {
    public static final ObjectMapper YAML = new ObjectMapper(new YAMLFactory()
            .disable(YAMLGenerator.Feature.WRITE_DOC_START_MARKER)
            .enable(YAMLGenerator.Feature.MINIMIZE_QUOTES)
            .enable(YAMLGenerator.Feature.LITERAL_BLOCK_STYLE))
            .disable(SerializationFeature.FAIL_ON_EMPTY_BEANS);

    private final Path repertoire;
    private final Map<String, DefinitionFlux> flux = new TreeMap<>();

    public RegistreFlux(Path repertoireExterne) {
        this.repertoire = repertoireExterne;
        recharger();
    }

    public synchronized void recharger() {
        flux.clear();
        try {
            for (Resource r : new PathMatchingResourcePatternResolver().getResources("classpath*:flux/*.yml")) {
                try (InputStream in = r.getInputStream()) { ajouter(YAML.readValue(in, DefinitionFlux.class)); }
            }
            if (repertoire != null && Files.isDirectory(repertoire)) {
                try (Stream<Path> s = Files.list(repertoire)) {
                    for (Path p : s.filter(f -> f.toString().endsWith(".yml")).sorted().toList()) ajouter(YAML.readValue(p.toFile(), DefinitionFlux.class));
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Lecture des définitions de flux impossible : " + e.getMessage(), e);
        }
    }

    private void ajouter(DefinitionFlux d) { if (d != null && d.code() != null) flux.put(d.code(), d); }

    public synchronized Collection<DefinitionFlux> tous() { return flux.values(); }

    public synchronized Optional<DefinitionFlux> get(String code) { return Optional.ofNullable(flux.get(code)); }

    /** Enregistre (ou remplace) un flux dans le répertoire externe. */
    public synchronized Path enregistrer(DefinitionFlux d) {
        if (repertoire == null) throw new IllegalStateException("Aucun répertoire de flux configuré");
        if (d.code() == null || !d.code().matches("[A-Za-z0-9_-]{2,40}")) throw new IllegalArgumentException("Code de flux invalide : " + d.code());
        try {
            Files.createDirectories(repertoire);
            Path f = repertoire.resolve(d.code() + ".yml");
            YAML.writeValue(f.toFile(), d);
            flux.put(d.code(), d);
            return f;
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public static DefinitionFlux lire(String yaml) {
        try { return YAML.readValue(yaml, DefinitionFlux.class); }
        catch (IOException e) { throw new IllegalArgumentException("Définition YAML invalide : " + e.getMessage(), e); }
    }

    public static String ecrire(DefinitionFlux d) {
        try { return YAML.writeValueAsString(d); } catch (IOException e) { throw new UncheckedIOException(e); }
    }
}
