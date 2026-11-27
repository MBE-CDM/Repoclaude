package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.NommageFichier;
import ma.eqdom.middleware.fimp01.fichier.PhotoCsvWriter;
import ma.eqdom.middleware.fimp01.mapping.LigneHub;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import org.springframework.batch.item.Chunk;
import org.springframework.batch.item.ExecutionContext;
import org.springframework.batch.item.ItemStreamWriter;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Écrit la photo par chunks dans un fichier local impayes_YYYYMMDD.csv.tmp. Ce fichier canonique est la base
 * des trois patterns de livraison (et du redépôt à l'identique).
 */
public class PhotoItemWriter implements ItemStreamWriter<LigneHub> {
    private final Fimp01Properties props;
    private final Repertoires reps;
    private final SuiviPhoto suivi;
    private PhotoCsvWriter csv;

    public PhotoItemWriter(Fimp01Properties props, Repertoires reps, SuiviPhoto suivi) { this.props = props; this.reps = reps; this.suivi = suivi; }

    public Path fichierEnCours() { return reps.enCours().resolve(NommageFichier.temporaire(suivi.dateArrete())); }

    @Override
    public void open(ExecutionContext ctx) {
        try {
            Files.deleteIfExists(fichierEnCours());
            csv = new PhotoCsvWriter(fichierEnCours(), props.fichier());
        } catch (IOException e) { throw new Fimp01Exception(CodeErreur.E005, "création du fichier impossible : " + e.getMessage(), e); }
    }

    @Override
    public void write(Chunk<? extends LigneHub> chunk) {
        try {
            for (LigneHub l : chunk) csv.ecrire(l);
            csv.flush();
        } catch (IOException e) { throw new Fimp01Exception(CodeErreur.E005, "écriture du fichier impossible : " + e.getMessage(), e); }
    }

    @Override public void update(ExecutionContext ctx) {}

    @Override
    public void close() {
        try { if (csv != null) csv.close(); } catch (IOException e) { throw new Fimp01Exception(CodeErreur.E005, "fermeture du fichier impossible : " + e.getMessage(), e); }
        csv = null;
    }
}
