package ma.eqdom.middleware.moteur.fiche;

import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Lecture d'une fiche unitaire .docx : suite ordonnée de paragraphes et de tableaux (lignes → cellules → texte).
 * Analyse XML durcie (pas de DTD ni d'entités externes) : le fichier est une donnée non fiable.
 */
public final class DocumentFiche {
    private static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private static final long TAILLE_MAX = 20L * 1024 * 1024;

    public sealed interface Bloc permits Paragraphe, Tableau {}
    public record Paragraphe(String texte) implements Bloc {}
    public record Tableau(List<List<String>> lignes) implements Bloc {
        public List<String> entete() { return lignes.isEmpty() ? List.of() : lignes.get(0); }
    }

    private final List<Bloc> blocs;

    private DocumentFiche(List<Bloc> blocs) { this.blocs = blocs; }

    public List<Bloc> blocs() { return blocs; }

    public List<Tableau> tableaux() { return blocs.stream().filter(b -> b instanceof Tableau).map(b -> (Tableau) b).toList(); }

    public static DocumentFiche lire(InputStream docx) throws IOException {
        byte[] xml = null;
        try (ZipInputStream zip = new ZipInputStream(docx)) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                if (e.getName().equals("word/document.xml")) { xml = zip.readNBytes((int) TAILLE_MAX); break; }
            }
        }
        if (xml == null) throw new IOException("Fichier .docx invalide : word/document.xml introuvable");
        try {
            DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
            f.setNamespaceAware(true);
            f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            f.setExpandEntityReferences(false);
            var doc = f.newDocumentBuilder().parse(new ByteArrayInputStream(xml));
            Element body = (Element) doc.getElementsByTagNameNS(W, "body").item(0);
            List<Bloc> blocs = new ArrayList<>();
            for (Node n = body.getFirstChild(); n != null; n = n.getNextSibling()) {
                if (!(n instanceof Element el)) continue;
                if ("p".equals(el.getLocalName())) { String t = texte(el).trim(); if (!t.isEmpty()) blocs.add(new Paragraphe(t)); }
                else if ("tbl".equals(el.getLocalName())) blocs.add(tableau(el));
            }
            return new DocumentFiche(blocs);
        } catch (Exception ex) {
            throw new IOException("Lecture de la fiche impossible : " + ex.getMessage(), ex);
        }
    }

    private static Tableau tableau(Element tbl) {
        List<List<String>> lignes = new ArrayList<>();
        for (Node r = tbl.getFirstChild(); r != null; r = r.getNextSibling()) {
            if (!(r instanceof Element tr) || !"tr".equals(tr.getLocalName())) continue;
            List<String> cellules = new ArrayList<>();
            for (Node c = tr.getFirstChild(); c != null; c = c.getNextSibling()) {
                if (!(c instanceof Element tc) || !"tc".equals(tc.getLocalName())) continue;
                List<String> paras = new ArrayList<>();
                for (Node p = tc.getFirstChild(); p != null; p = p.getNextSibling()) {
                    if (p instanceof Element pe && "p".equals(pe.getLocalName())) paras.add(texte(pe));
                    else if (p instanceof Element te && "tbl".equals(te.getLocalName())) paras.add(texte(te));
                }
                cellules.add(String.join("\n", paras).trim());
            }
            lignes.add(cellules);
        }
        return new Tableau(lignes);
    }

    /** Texte d'un élément : runs w:t, sauts w:br, tabulations. Les tirets insécables sont normalisés. */
    private static String texte(Element e) {
        StringBuilder sb = new StringBuilder();
        NodeList all = e.getElementsByTagNameNS(W, "*");
        for (int i = 0; i < all.getLength(); i++) {
            Node n = all.item(i);
            switch (n.getLocalName()) {
                case "t" -> sb.append(n.getTextContent());
                case "br", "cr" -> sb.append('\n');
                case "tab" -> sb.append('\t');
                case "p" -> { if (sb.length() > 0 && sb.charAt(sb.length() - 1) != '\n' && i > 0) sb.append('\n'); }
                default -> { }
            }
        }
        return sb.toString().replace('‑', '-').replace(' ', ' ').replace(' ', ' ');
    }
}
