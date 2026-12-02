package ma.eqdom.middleware.connecteur;

import net.schmizz.sshj.SSHClient;
import net.schmizz.sshj.sftp.SFTPClient;
import net.schmizz.sshj.transport.verification.PromiscuousVerifier;
import net.schmizz.sshj.xfer.InMemorySourceFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Dépôt atomique d'un fichier chez le destinataire (RT06) : écriture en .tmp, renommage en nom final, puis sémaphore .ok.
 * LOCAL : répertoire monté (ou racine simulant le SFTP du Hub en recette) ; SFTP : serveur du destinataire (clé SSH).
 */
public class DepotFichier {
    private final ConnecteursProperties.Depot c;

    public DepotFichier(ConnecteursProperties.Depot c) { this.c = c; }

    public String description(String repertoire) {
        return "LOCAL".equalsIgnoreCase(c.mode()) ? Path.of(c.racineLocale()).toAbsolutePath() + repertoire
                : "sftp://" + c.user() + "@" + c.host() + ":" + c.port() + repertoire;
    }

    public void deposer(String repertoire, String nom, String contenu, String semaphore) throws IOException {
        byte[] octets = contenu.getBytes(StandardCharsets.UTF_8);
        if ("LOCAL".equalsIgnoreCase(c.mode())) {
            Path dir = Path.of(c.racineLocale()).resolve(repertoire.replaceFirst("^/", ""));
            Files.createDirectories(dir);
            Path tmp = dir.resolve(nom + ".tmp");
            Files.write(tmp, octets);
            StockageFlux.deplacerAtomique(tmp, dir.resolve(nom));
            if (Files.size(dir.resolve(nom)) != octets.length) throw new IOException("taille déposée incorrecte");
            if (semaphore != null) Files.write(dir.resolve(semaphore), new byte[0]);
            return;
        }
        try (SSHClient ssh = new SSHClient()) {
            ssh.addHostKeyVerifier(new PromiscuousVerifier());
            ssh.setConnectTimeout(20000);
            ssh.connect(c.host(), c.port());
            if (c.cleePrivee() != null && !c.cleePrivee().isBlank()) ssh.authPublickey(c.user(), ssh.loadKeys(c.cleePrivee()));
            else ssh.authPassword(c.user(), c.password());
            try (SFTPClient sftp = ssh.newSFTPClient()) {
                String d = repertoire.replaceFirst("/$", "");
                sftp.put(source(nom + ".tmp", octets), d + "/" + nom + ".tmp");
                if (sftp.size(d + "/" + nom + ".tmp") != octets.length) throw new IOException("taille déposée incorrecte");
                if (sftp.statExistence(d + "/" + nom) != null) sftp.rm(d + "/" + nom);
                sftp.rename(d + "/" + nom + ".tmp", d + "/" + nom);
                if (semaphore != null) sftp.put(source(semaphore, new byte[0]), d + "/" + semaphore);
            }
        }
    }

    private static InMemorySourceFile source(String nom, byte[] octets) {
        return new InMemorySourceFile() {
            @Override public String getName() { return nom; }
            @Override public long getLength() { return octets.length; }
            @Override public InputStream getInputStream() { return new ByteArrayInputStream(octets); }
        };
    }
}
