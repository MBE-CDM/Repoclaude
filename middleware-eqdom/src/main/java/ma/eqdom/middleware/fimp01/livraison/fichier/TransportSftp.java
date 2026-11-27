package ma.eqdom.middleware.fimp01.livraison.fichier;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.NommageFichier;
import net.schmizz.sshj.SSHClient;
import net.schmizz.sshj.sftp.FileMode;
import net.schmizz.sshj.sftp.RemoteResourceInfo;
import net.schmizz.sshj.sftp.SFTPClient;
import net.schmizz.sshj.transport.verification.PromiscuousVerifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

/**
 * Dépôt SFTP sur le serveur du Hub (CI-IMP-B) : authentification par clé SSH dédiée (mot de passe toléré en recette),
 * écriture sous impayes_YYYYMMDD.csv.tmp (hors masque impayes_*.csv), contrôle de taille, puis renommage.
 * ACK = le .csv renommé est présent dans le répertoire distant avec la bonne taille.
 */
public class TransportSftp implements TransportFichier {
    private static final Logger LOG = LoggerFactory.getLogger(TransportSftp.class);
    private final Fimp01Properties.Sftp c;

    public TransportSftp(Fimp01Properties.Sftp c) { this.c = c; }

    @Override public String description() { return "sftp://" + c.user() + "@" + c.host() + ":" + c.port() + c.repertoireDepot(); }

    private interface Action<T> { T executer(SFTPClient sftp) throws IOException; }

    private <T> T session(Action<T> a) throws IOException {
        try (SSHClient ssh = new SSHClient()) {
            if (c.empreinteHote() != null && !c.empreinteHote().isBlank()) ssh.addHostKeyVerifier(c.empreinteHote());
            else { LOG.warn("Empreinte de la clé hôte SFTP non configurée : vérification désactivée (à proscrire en production)"); ssh.addHostKeyVerifier(new PromiscuousVerifier()); }
            ssh.setConnectTimeout((int) c.timeout().toMillis());
            ssh.setTimeout((int) c.timeout().toMillis());
            ssh.connect(c.host(), c.port());
            boolean cle = c.cleePrivee() != null && !c.cleePrivee().toString().isBlank() && java.nio.file.Files.exists(c.cleePrivee());
            if (!cle && (c.password() == null || c.password().isBlank())) throw new IOException("aucune clé SSH lisible (" + c.cleePrivee() + ") ni mot de passe configuré");
            if (cle) ssh.authPublickey(c.user(), c.passphrase() == null ? ssh.loadKeys(c.cleePrivee().toString()) : ssh.loadKeys(c.cleePrivee().toString(), c.passphrase()));
            else ssh.authPassword(c.user(), c.password());
            try (SFTPClient sftp = ssh.newSFTPClient()) { return a.executer(sftp); }
        }
    }

    @Override
    public long deposer(Path local, String nomFinal) throws IOException {
        long attendu = Files.size(local);
        String dir = c.repertoireDepot().replaceFirst("/$", "");
        String tmp = dir + "/" + nomFinal + NommageFichier.SUFFIXE_TEMPORAIRE, fin = dir + "/" + nomFinal;
        return session(sftp -> {
            sftp.put(local.toString(), tmp);
            long tailleTmp = sftp.size(tmp);
            if (tailleTmp != attendu) throw new IOException("taille déposée " + tailleTmp + " ≠ " + attendu + " octets");
            if (sftp.statExistence(fin) != null) sftp.rm(fin); // redépôt à l'identique
            sftp.rename(tmp, fin);
            long taille = sftp.size(fin);
            if (taille != attendu) throw new IOException("taille finale " + taille + " ≠ " + attendu + " octets");
            return taille;
        });
    }

    @Override
    public List<FichierDistant> listerRetours() throws IOException {
        return session(sftp -> {
            if (sftp.statExistence(c.repertoireRetours()) == null) return List.of();
            List<RemoteResourceInfo> l = sftp.ls(c.repertoireRetours(), (net.schmizz.sshj.sftp.RemoteResourceFilter) r -> r.getAttributes().getType() == FileMode.Type.REGULAR && NommageFichier.RETOUR_HUB.matcher(r.getName()).matches());
            return l.stream().map(r -> new FichierDistant(r.getName(), Instant.ofEpochSecond(r.getAttributes().getMtime()))).toList();
        });
    }

    @Override
    public void recuperer(String nom, Path destination) throws IOException {
        session(sftp -> { sftp.get(c.repertoireRetours().replaceFirst("/$", "") + "/" + Path.of(nom).getFileName(), destination.toString()); return null; });
    }
}
