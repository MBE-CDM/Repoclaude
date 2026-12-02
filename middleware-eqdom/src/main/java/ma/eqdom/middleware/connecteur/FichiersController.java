package ma.eqdom.middleware.connecteur;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Fichiers des dépôts locaux, consultables et modifiables depuis la console :
 * « hub » = ce que le middleware dépose chez le destinataire (sftp-hub), « middleware » = ce que les émetteurs déposent
 * au middleware (sftp-middleware : lots entrants, comptes rendus). Aucun accès hors de ces deux racines.
 */
@RestController
@RequestMapping("/console/api/fichiers")
@ConditionalOnProperty(prefix = "middleware.connecteurs", name = "actif", havingValue = "true")
public class FichiersController {
    private final ConnecteursProperties props;

    public FichiersController(ConnecteursProperties props) { this.props = props; }

    private Path racine(String espace) {
        return switch (espace == null ? "hub" : espace) {
            case "hub" -> Path.of(props.depot().racineLocale()).toAbsolutePath().normalize();
            case "middleware" -> Path.of(props.racineEntree()).toAbsolutePath().normalize();
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "espace inconnu : " + espace);
        };
    }

    private Path resoudre(String espace, String chemin) {
        Path r = racine(espace);
        Path p = r.resolve((chemin == null ? "" : chemin).replace('\\', '/').replaceFirst("^/+", "")).normalize();
        if (!p.startsWith(r) || p.equals(r)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "chemin invalide : " + chemin);
        return p;
    }

    @GetMapping
    public Map<String, Object> liste() throws IOException {
        Map<String, Object> m = new LinkedHashMap<>();
        for (String e : List.of("hub", "middleware")) {
            Path r = racine(e);
            List<Map<String, Object>> l = new ArrayList<>();
            if (Files.isDirectory(r)) try (Stream<Path> s = Files.walk(r)) {
                for (Path p : s.filter(Files::isRegularFile).sorted().toList()) {
                    Map<String, Object> f = new LinkedHashMap<>();
                    f.put("chemin", "/" + r.relativize(p).toString().replace('\\', '/'));
                    f.put("taille", Files.size(p));
                    f.put("modifie", Files.getLastModifiedTime(p).toInstant());
                    l.add(f);
                }
            }
            m.put(e, Map.of("racine", r.toString(), "fichiers", l));
        }
        return m;
    }

    @GetMapping(value = "/contenu", produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public String lire(@RequestParam(defaultValue = "hub") String espace, @RequestParam String chemin) throws IOException {
        Path p = resoudre(espace, chemin);
        if (!Files.isRegularFile(p)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "fichier absent : " + chemin);
        return Files.readString(p, StandardCharsets.UTF_8);
    }

    /** Enregistre (crée ou remplace) un fichier : écriture .tmp puis renommage atomique, sémaphore optionnel. */
    @PutMapping(consumes = MediaType.ALL_VALUE)
    public Map<String, Object> ecrire(@RequestParam(defaultValue = "hub") String espace, @RequestParam String chemin,
                                      @RequestParam(required = false) String semaphore, @RequestBody(required = false) String contenu) throws IOException {
        Path p = resoudre(espace, chemin);
        Files.createDirectories(p.getParent());
        Path tmp = p.resolveSibling(p.getFileName() + ".tmp");
        Files.writeString(tmp, contenu == null ? "" : contenu, StandardCharsets.UTF_8);
        StockageFlux.deplacerAtomique(tmp, p);
        if (semaphore != null && !semaphore.isBlank()) {
            Path sem = p.resolveSibling(semaphore).normalize();
            if (!sem.startsWith(racine(espace))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "sémaphore invalide : " + semaphore);
            Files.write(sem, new byte[0]);
        }
        return Map.of("chemin", chemin, "emplacement", p.toString(), "taille", Files.size(p));
    }

    @DeleteMapping
    public Map<String, Object> supprimer(@RequestParam(defaultValue = "hub") String espace, @RequestParam String chemin) throws IOException {
        return Map.of("supprime", Files.deleteIfExists(resoudre(espace, chemin)));
    }
}
