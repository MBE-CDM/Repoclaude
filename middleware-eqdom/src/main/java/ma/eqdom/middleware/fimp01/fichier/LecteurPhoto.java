package ma.eqdom.middleware.fimp01.fichier;

import com.opencsv.CSVParserBuilder;
import com.opencsv.CSVReader;
import com.opencsv.CSVReaderBuilder;
import com.opencsv.exceptions.CsvValidationException;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * Relecture en streaming d'un fichier CSV (photo générée ou fichier retour du Hub), colonne par NOM
 * et non par position : indispensable pour les fichiers retour dont l'entête complet est à confirmer (PO-09).
 */
public class LecteurPhoto implements Closeable, Iterator<Map<String, String>> {
    private final CSVReader reader;
    private final List<String> entete;
    private String[] suivante;

    public LecteurPhoto(Path fichier, Fimp01Properties.Fichier f) throws IOException {
        this.reader = new CSVReaderBuilder(new InputStreamReader(Files.newInputStream(fichier), Charset.forName(f.encodage())))
                .withCSVParser(new CSVParserBuilder().withSeparator(f.separateurChar()).build()).build();
        String[] h = lire();
        this.entete = h == null ? List.of() : Arrays.stream(h).map(s -> s.replace("﻿", "")).toList();
        this.suivante = lire();
    }

    private String[] lire() throws IOException {
        try {
            String[] l;
            do { l = reader.readNext(); } while (l != null && l.length == 1 && l[0].isEmpty());
            return l;
        } catch (CsvValidationException e) { throw new IOException(e); }
    }

    public List<String> entete() { return entete; }

    /** Nombre de colonnes de la prochaine ligne (contrôle de structure). */
    public int largeurSuivante() { return suivante == null ? -1 : suivante.length; }

    @Override public boolean hasNext() { return suivante != null; }

    @Override public Map<String, String> next() {
        if (suivante == null) throw new NoSuchElementException();
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < entete.size(); i++) m.put(entete.get(i), i < suivante.length ? suivante[i] : "");
        try { suivante = lire(); } catch (IOException e) { throw new UncheckedIOException(e); }
        return m;
    }

    @Override public void close() throws IOException { reader.close(); }
}
