package ma.eqdom.middleware.fimp01.controle;

import ma.eqdom.middleware.fimp01.supervision.CodeErreur;

/** Anomalie de ligne (E003 / E004) : la ligne est transmise telle quelle, l'anomalie est journalisée. */
public record Anomalie(CodeErreur code, String champ, String message, long numeroLigne, String idImpaye, String numeroEcheance) {
    public Anomalie avecIdentifiants(String id, String numeroEcheance) {
        return new Anomalie(code, champ, message, numeroLigne, id, numeroEcheance);
    }
}
