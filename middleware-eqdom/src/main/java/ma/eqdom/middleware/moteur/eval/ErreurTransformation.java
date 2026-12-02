package ma.eqdom.middleware.moteur.eval;

/** Échec d'un contrôle ou d'une transformation, rattaché à une catégorie (traduite en code de la fiche). */
public class ErreurTransformation extends RuntimeException {
    public enum Categorie { STRUCTURE, OBLIGATOIRE, FORMAT, TRANSCO, DOUBLON }

    private final Categorie categorie;

    public ErreurTransformation(Categorie categorie, String message) {
        super(message);
        this.categorie = categorie;
    }

    public Categorie categorie() { return categorie; }
}
