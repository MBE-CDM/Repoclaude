package ma.eqdom.middleware.fimp01.livraison;

import java.util.List;

/**
 * Bilan d'intégration renvoyé par le Hub, quel que soit le pattern : lignes intégrées (archive) et rejetées (erreurs).
 * Les rejets ne portent que des identifiants techniques et le motif, jamais de donnée sensible.
 */
public record BilanIntegration(long lignesIntegrees, long lignesRejetees, List<Rejet> rejets, List<String> sources) {

    public record Rejet(String ligneNumero, String codeErreur, String messageErreur, String idImpayeCbs, String numeroEcheance) {}

    public BilanIntegration {
        rejets = rejets == null ? List.of() : List.copyOf(rejets);
        sources = sources == null ? List.of() : List.copyOf(sources);
    }
}
