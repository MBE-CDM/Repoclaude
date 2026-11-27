package ma.eqdom.middleware.fimp01.livraison.fichier;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

/** Transport du pattern 3 (SFTP ou CFT) : dépôt du fichier et accès aux fichiers retour du Hub. */
public interface TransportFichier {
    record FichierDistant(String nom, Instant modifieLe) {}

    String description();

    /** Dépose le fichier sous son nom final de façon atomique ; renvoie la taille constatée côté cible (ACK). */
    long deposer(Path local, String nomFinal) throws IOException;

    List<FichierDistant> listerRetours() throws IOException;

    void recuperer(String nom, Path destination) throws IOException;
}
