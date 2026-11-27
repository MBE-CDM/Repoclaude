package ma.eqdom.middleware.fimp01.fichier;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.regex.Pattern;

/** Nomenclature imposée par le Hub (RT07) : impayes_YYYYMMDD.csv, YYYYMMDD = date d'arrêté J-1. */
public final class NommageFichier {
    public static final DateTimeFormatter YYYYMMDD = DateTimeFormatter.BASIC_ISO_DATE;
    /** Masque de collecte du Hub (insensible à la casse) – un nom en .tmp n'y correspond pas. */
    public static final Pattern MASQUE_HUB = Pattern.compile("(?i)^impayes_.*\\.csv$");
    public static final Pattern NOM_PRODUIT = Pattern.compile("^impayes_(\\d{8})\\.csv$");
    /** Fichiers retour produits par le Hub (jamais par le Middleware). */
    public static final Pattern RETOUR_HUB = Pattern.compile("^import_impayes_(errors|archive)_(.+)_(.+)\\.csv$", Pattern.CASE_INSENSITIVE);
    public static final String SUFFIXE_TEMPORAIRE = ".tmp";

    private NommageFichier() {}

    public static String nom(LocalDate dateArrete) { return "impayes_" + dateArrete.format(YYYYMMDD) + ".csv"; }
    public static String temporaire(LocalDate dateArrete) { return nom(dateArrete) + SUFFIXE_TEMPORAIRE; }
}
