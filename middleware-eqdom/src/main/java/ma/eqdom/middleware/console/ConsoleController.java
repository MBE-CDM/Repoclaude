package ma.eqdom.middleware.console;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.RegistreFlux;
import ma.eqdom.middleware.moteur.eval.Fonctions;
import ma.eqdom.middleware.moteur.fiche.ImportFiche;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * API de la console de test : liste des flux, définition, exécution d'un test (systèmes cibles simulés),
 * import d'une nouvelle fiche .docx et enregistrement de sa définition.
 */
@RestController
@ConditionalOnWebApplication
@RequestMapping("/console/api")
public class ConsoleController {
    private final RegistreFlux registre;

    private final org.springframework.beans.factory.ObjectProvider<org.springframework.boot.info.BuildProperties> build;

    public ConsoleController(RegistreFlux registre, org.springframework.beans.factory.ObjectProvider<org.springframework.boot.info.BuildProperties> build) {
        this.registre = registre; this.build = build;
    }

    /** Version de l'application (date de compilation) : affichée dans l'en-tête pour vérifier que la dernière version tourne. */
    @GetMapping("/version")
    public Map<String, Object> version() {
        var b = build.getIfAvailable();
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("version", b == null ? "dev" : b.getVersion());
        m.put("compileLe", b == null || b.getTime() == null ? null : b.getTime().toString());
        m.put("fonctions", java.util.List.of("connecteurs", "fichiers", "rabbitmq", "referentiels-p7"));
        return m;
    }

    public record Resume(String code, String libelle, String version, String statut, DefinitionFlux.Pattern pattern, int exemples, String fiche, String origine) {}

    @GetMapping("/flux")
    public List<Resume> flux() {
        return registre.tous().stream().map(d -> new Resume(d.code(), d.libelle(), d.version(), d.statut(), d.pattern(),
                d.exemples() == null ? 0 : d.exemples().size(), d.fiche(), registre.origine(d.code()))).toList();
    }

    @GetMapping("/flux/{code}")
    public Map<String, Object> definition(@PathVariable String code) {
        DefinitionFlux d = registre.get(code).orElseThrow(() -> new IllegalArgumentException("Flux inconnu : " + code));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("definition", d);
        m.put("yaml", RegistreFlux.ecrire(d));
        m.put("origine", registre.origine(code));
        return m;
    }

    /** Requête de test : soit un flux enregistré (code), soit une définition non enregistrée (yaml, ex. brouillon importé). */
    public record RequeteTest(String code, String yaml, String entree, Map<String, String> options) {}

    @PostMapping("/tester")
    public ResultatTest tester(@RequestBody RequeteTest q) {
        DefinitionFlux d = q.yaml() != null && !q.yaml().isBlank() ? RegistreFlux.lire(q.yaml())
                : registre.get(q.code()).orElseThrow(() -> new IllegalArgumentException("Flux inconnu : " + q.code()));
        if (d.entree() == null || d.entree().type() == null || d.sortie() == null || d.sortie().type() == null)
            throw new IllegalArgumentException("Définition incomplète : connecteurs d'entrée et de sortie obligatoires");
        return new MoteurTest(d, q.options()).executer(q.entree());
    }

    @PostMapping("/fiches/importer")
    public Map<String, Object> importer(@RequestParam("fiche") MultipartFile fiche) throws IOException {
        String nom = fiche.getOriginalFilename() == null ? "fiche.docx" : fiche.getOriginalFilename().replaceAll("[^\\w .()-]", "_");
        if (!nom.toLowerCase().endsWith(".docx")) throw new IllegalArgumentException("Format attendu : fiche unitaire Word (.docx)");
        ImportFiche.Resultat r = ImportFiche.importer(fiche.getInputStream(), nom);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("definition", r.definition());
        m.put("yaml", RegistreFlux.ecrire(r.definition()));
        m.put("contrats", r.contrats());
        m.put("avertissements", r.avertissements());
        m.put("statistiques", r.statistiques());
        m.put("existe", registre.get(r.definition().code()).isPresent());
        return m;
    }

    /** Enregistre une définition (brouillon importé ou définition corrigée) dans le répertoire des flux. */
    @PostMapping(value = "/flux", consumes = "text/plain")
    public Resume enregistrer(@RequestBody String yaml) {
        DefinitionFlux d = RegistreFlux.lire(yaml);
        registre.enregistrer(d);
        return new Resume(d.code(), d.libelle(), d.version(), d.statut(), d.pattern(), d.exemples() == null ? 0 : d.exemples().size(), d.fiche(), registre.origine(d.code()));
    }

    /** Supprime la version importée d'un flux ; la version livrée (s'il y en a une) redevient active. */
    @org.springframework.web.bind.annotation.DeleteMapping("/flux/{code}/import")
    public Map<String, Object> supprimerImport(@PathVariable String code) {
        boolean supprime = registre.supprimerImport(code);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("supprime", supprime);
        m.put("origine", registre.get(code).isPresent() ? registre.origine(code) : null);
        return m;
    }

    @GetMapping("/fonctions")
    public List<Fonctions.Description> fonctions() { return Fonctions.catalogue(); }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class, IOException.class,
            ma.eqdom.middleware.moteur.eval.ErreurTransformation.class})
    public ResponseEntity<Map<String, String>> erreur(Exception e) {
        String m = e.getMessage() == null ? e.toString() : e.getMessage();
        if (e instanceof ma.eqdom.middleware.moteur.eval.ErreurTransformation) m = "Définition du flux à corriger : " + m;
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("erreur", m));
    }
}
