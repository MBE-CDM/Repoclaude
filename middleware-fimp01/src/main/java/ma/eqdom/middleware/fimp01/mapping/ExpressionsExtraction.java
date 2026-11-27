package ma.eqdom.middleware.fimp01.mapping;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Expressions d'extraction du § 7 (statut_impaye, nb_jours_impaye), isolées pour pouvoir basculer vers une
 * vue Infocentre (PO-05) : si la requête fournit les colonnes STATUT_IMPAYE / NB_JOURS_IMPAYE, elles priment.
 */
public final class ExpressionsExtraction {
    private ExpressionsExtraction() {}

    /** RSTRGL = 0 → PAYE ; MNTREG > 0 et RSTRGL > 0 → PARTIEL_PAYE ; sinon IMPAYE. Vide si un montant manque. */
    public static String statut(BigDecimal mntreg, BigDecimal rstrgl) {
        if (mntreg == null || rstrgl == null) return "";
        if (rstrgl.signum() == 0) return "PAYE";
        if (mntreg.signum() > 0 && rstrgl.signum() > 0) return "PARTIEL_PAYE";
        return "IMPAYE";
    }

    /** max(0, DATEXT − DATECH) en jours calendaires ; vide si une date manque. */
    public static String nbJours(LocalDate datext, LocalDate datech) {
        if (datext == null || datech == null) return "";
        return String.valueOf(Math.max(0, ChronoUnit.DAYS.between(datech, datext)));
    }
}
