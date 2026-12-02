package ma.eqdom.middleware.fimp01.livraison.fichier;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.NommageFichier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

/**
 * Transfert Axway CFT : commande {@code CFTUTL SEND PART=… IDF=… FNAME=… NFNAME=…} lancée sans shell
 * (arguments séparés, aucune interprétation). ACK = code retour 0 : la demande de transfert est acceptée
 * par le moniteur CFT, qui garantit la livraison et le nom final NFNAME côté Hub.
 * Les fichiers retour du Hub sont reçus par CFT dans le répertoire de réception local.
 */
public class TransportCft implements TransportFichier {
    private static final Logger LOG = LoggerFactory.getLogger(TransportCft.class);
    private final Fimp01Properties.Cft c;

    public TransportCft(Fimp01Properties.Cft c) { this.c = c; }

    @Override public String description() { return "cft://" + c.part() + "/" + c.idf(); }

    @Override
    public long deposer(Path local, String nomFinal) throws IOException {
        List<String> cmd = new ArrayList<>();
        cmd.add(c.commande());
        for (String a : c.arguments()) cmd.add(a.replace("{fichier}", local.toAbsolutePath().toString()).replace("{nom}", nomFinal)
                .replace("{part}", c.part()).replace("{idf}", c.idf()).replace("{parm}", c.parm()));
        Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
        boolean fini;
        try { fini = p.waitFor(c.timeout().toMillis(), TimeUnit.MILLISECONDS); }
        catch (InterruptedException e) { p.destroyForcibly(); Thread.currentThread().interrupt(); throw new IOException("CFT interrompu"); }
        String sortie = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
        if (!fini) { p.destroyForcibly(); throw new IOException("CFT : délai dépassé (" + c.timeout() + ")"); }
        LOG.info("CFT SEND {} → code retour {} : {}", nomFinal, p.exitValue(), sortie.replaceAll("\\s+", " "));
        if (p.exitValue() != 0) throw new IOException("CFT : code retour " + p.exitValue() + " – " + sortie);
        return Files.size(local);
    }

    @Override
    public List<FichierDistant> listerRetours() throws IOException {
        if (c.repertoireReception() == null || !Files.isDirectory(c.repertoireReception())) return List.of();
        try (Stream<Path> s = Files.list(c.repertoireReception())) {
            return s.filter(f -> NommageFichier.RETOUR_HUB.matcher(f.getFileName().toString()).matches())
                    .map(f -> { try { return new FichierDistant(f.getFileName().toString(), Files.getLastModifiedTime(f).toInstant()); } catch (IOException e) { throw new java.io.UncheckedIOException(e); } })
                    .toList();
        }
    }

    @Override
    public void recuperer(String nom, Path destination) throws IOException {
        Files.copy(c.repertoireReception().resolve(Path.of(nom).getFileName()), destination, StandardCopyOption.REPLACE_EXISTING);
    }
}
