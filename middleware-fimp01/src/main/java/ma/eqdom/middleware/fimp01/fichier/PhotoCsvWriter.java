package ma.eqdom.middleware.fimp01.fichier;

import com.opencsv.CSVWriter;
import com.opencsv.ICSVWriter;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.mapping.ColonneHub;
import ma.eqdom.middleware.fimp01.mapping.EnteteHub;
import ma.eqdom.middleware.fimp01.mapping.LigneHub;

import java.io.BufferedWriter;
import java.io.Closeable;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.math.BigDecimal;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Écriture en streaming de la photo au format CI-IMP-B avec OpenCSV (le Hub lit avec OpenCSV) :
 * entête exact, séparateur / encodage / fin de ligne de la configuration, guillemets uniquement si nécessaire,
 * champ vide = rien entre deux séparateurs, pas de ligne trailer.
 */
public class PhotoCsvWriter implements Closeable {
    private final ICSVWriter csv;
    private final String valeurSupplementaire;
    private long lignes;
    private BigDecimal sommeRestantDu = BigDecimal.ZERO.setScale(2);

    public PhotoCsvWriter(Path fichier, Fimp01Properties.Fichier f) throws IOException {
        Files.createDirectories(fichier.getParent());
        var out = new BufferedWriter(new OutputStreamWriter(Files.newOutputStream(fichier), Charset.forName(f.encodage())), 1 << 16);
        this.csv = new CSVWriter(out, f.separateurChar(), CSVWriter.DEFAULT_QUOTE_CHARACTER, CSVWriter.DEFAULT_ESCAPE_CHARACTER, f.finDeLigne().valeur);
        var sup = f.colonneSupplementaire();
        this.valeurSupplementaire = sup == null || sup.nom() == null || sup.nom().isBlank() ? null : (sup.valeur() == null ? "" : sup.valeur());
        csv.writeNext(EnteteHub.colonnes(f).toArray(String[]::new), false);
    }

    public void ecrire(LigneHub l) {
        csv.writeNext(l.versTableau(valeurSupplementaire), false);
        lignes++;
        String r = l.get(ColonneHub.MONTANT_RESTANT_DU);
        if (!r.isEmpty()) sommeRestantDu = sommeRestantDu.add(new BigDecimal(r));
    }

    public long lignes() { return lignes; }
    public BigDecimal sommeRestantDu() { return sommeRestantDu; }

    public void flush() throws IOException { csv.flush(); }

    @Override public void close() throws IOException { csv.close(); }
}
