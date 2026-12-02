package ma.eqdom.middleware.fimp01.livraison;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Identité et totaux de contrôle d'une photo (photoId = FIMP01-YYYYMMDD : clé d'idempotence). */
public record ContextePhoto(LocalDate dateArrete, String traceId, String nomFichier, long lignes, BigDecimal sommeRestantDu) {
    public String photoId() { return "FIMP01-" + dateArrete.format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE); }
}
