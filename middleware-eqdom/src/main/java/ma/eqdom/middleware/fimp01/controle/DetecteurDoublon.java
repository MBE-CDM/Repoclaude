package ma.eqdom.middleware.fimp01.controle;

/**
 * Doublon d'id_impaye dans l'extraction : les deux lignes sont transmises, le doublon est journalisé (E003)
 * et le Hub décide. La requête trie sur NUMCNT, NUMECH, TYPECH : les doublons sont adjacents,
 * d'où une détection à mémoire constante, compatible avec le streaming.
 */
public class DetecteurDoublon {
    private String precedent;

    public boolean estDoublon(String idImpaye) {
        boolean d = idImpaye != null && !idImpaye.isEmpty() && idImpaye.equals(precedent);
        precedent = idImpaye;
        return d;
    }
}
