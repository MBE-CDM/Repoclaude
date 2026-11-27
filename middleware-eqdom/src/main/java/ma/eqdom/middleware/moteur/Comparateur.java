package ma.eqdom.middleware.moteur;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ma.eqdom.middleware.moteur.modele.ResultatTest;

import java.math.BigDecimal;
import java.util.Iterator;
import java.util.Map;

/** Compare une sortie produite à la sortie attendue de la fiche : JSON (sémantique, nombres normalisés) ou texte/CSV. */
public final class Comparateur {
    private Comparateur() {}

    public static ResultatTest.Comparaison comparer(String nom, String attendu, String obtenu) {
        if (obtenu == null) return new ResultatTest.Comparaison(nom, false, attendu, null, "valeur absente");
        String a = attendu.trim(), o = obtenu.trim();
        if (a.startsWith("{") || a.startsWith("[")) {
            try {
                JsonNode ja = MoteurTest.JSON.readTree(a), jo = MoteurTest.JSON.readTree(o);
                String diff = differenceJson("", ja, jo);
                return new ResultatTest.Comparaison(nom, diff == null, a, o, diff);
            } catch (Exception e) { /* comparaison textuelle */ }
        }
        String na = a.replace("\r\n", "\n"), no = o.replace("\r\n", "\n");
        if (na.equals(no)) return new ResultatTest.Comparaison(nom, true, a, o, null);
        String[] la = na.split("\n"), lo = no.split("\n");
        for (int i = 0; i < Math.max(la.length, lo.length); i++) {
            String x = i < la.length ? la[i] : "(fin)", y = i < lo.length ? lo[i] : "(fin)";
            if (!x.equals(y)) return new ResultatTest.Comparaison(nom, false, a, o, "ligne " + (i + 1) + " : attendu « " + x + " », obtenu « " + y + " »");
        }
        return new ResultatTest.Comparaison(nom, false, a, o, "différence");
    }

    private static String differenceJson(String chemin, JsonNode a, JsonNode o) {
        if (a.isNumber() && o.isNumber()) return new BigDecimal(a.asText()).compareTo(new BigDecimal(o.asText())) == 0 ? null : chemin + " : attendu " + a + ", obtenu " + o;
        if (a.isObject() && o.isObject()) {
            for (Iterator<Map.Entry<String, JsonNode>> it = a.fields(); it.hasNext(); ) {
                var e = it.next();
                if (!o.has(e.getKey())) return chemin + "/" + e.getKey() + " : absent";
                String d = differenceJson(chemin + "/" + e.getKey(), e.getValue(), o.get(e.getKey()));
                if (d != null) return d;
            }
            for (Iterator<String> it = o.fieldNames(); it.hasNext(); ) { String k = it.next(); if (!a.has(k)) return chemin + "/" + k + " : en trop"; }
            return null;
        }
        if (a.isArray() && o.isArray()) {
            if (a.size() != o.size()) return chemin + " : " + a.size() + " éléments attendus, " + o.size() + " obtenus";
            for (int i = 0; i < a.size(); i++) { String d = differenceJson(chemin + "[" + i + "]", a.get(i), o.get(i)); if (d != null) return d; }
            return null;
        }
        return a.equals(o) ? null : chemin + " : attendu " + a + ", obtenu " + o;
    }
}
