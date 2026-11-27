package ma.eqdom.middleware.fimp01.livraison;

/** ACK de livraison : cible, nombre de lignes livrées, bilan d'intégration si le pattern est synchrone. */
public record ResultatLivraison(String cible, long lignesLivrees, BilanIntegration bilanSynchrone) {}
