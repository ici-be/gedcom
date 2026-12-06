// Regroupements de métiers : les intitulés d'une même profession sous un seul titre
// (« Agent SNCB », « Agent SNCF », « Agréé aux chemins de fer » → « Cheminot »).
// Les intitulés d'origine restent visibles comme variantes. Le premier motif qui correspond l'emporte.

import { formeCle, titreAvecComplement } from './metiers-corrections'

export interface Regroupement {
  /** Titre affiché, et base de l'identifiant */
  titre: string
  /** Motif sur la forme de comparaison (sans accents, minuscules) */
  motif: RegExp
}

export const REGROUPEMENTS: Regroupement[] = [
  { titre: 'Cheminot', motif: /chemins? (de|der) fer|\bsncb\b|\bsncf\b|locomotive|^garde[- ]convoi|^chef de gare/ },
  { titre: 'Batelier', motif: /^(batelie(r|re)|maitre batelier|marinier|marin|capitaine (au long cours|de marine marchande)|navigateur|chargeur de bateaux|valet de rivage|fils de valet de la navigation)$/ },
  { titre: 'Domestique', motif: /^(servante|serviteur|serviteuse|domestique|valet( de (chambre|charrue))?|femme de (chambre|charge|menage|journees)|employee? de maison|dienstmeyt|dienstmeid)\b|\bdomestique\b/ },
  { titre: 'Journalier', motif: /^(journalier|journaliere|journhaliere)\b|^dagloon|^dagloner/ },
  { titre: 'Manœuvre', motif: /^(manoeuvre|manouvrier|manouvriere|manovrier)\b/ },
  { titre: 'Cultivateur', motif: /^(cultivateur|cultivatrice|laboureu(r|se)|fermier|fermiere|agriculteur|agricultrice|censier|censiere|pachter|pachtster|landbouwster|maitre fermier|proprietaire laboureur|moissonneur|aouteron)\b/ },
  { titre: 'Musicien', motif: /^(musicien|musicienne|artiste musicien(ne)?|menetrier|menetriere|pianiste|violoniste|violoncelliste|harpiste|flutiste|instrumentiste|organiste|compositeur|chanteur|chanteuse|cantatrice|chantre|chansonnier|chansonniere)\b|^joueu(r|se) d|^chef d['’]orchestr/ },
  { titre: 'Peintre', motif: /^(ouvrier |artiste )?peintre\b|^aquarelliste\b/ },
  { titre: 'Artiste', motif: /^(artiste|acrobate|equilibriste|prestidigitateur|jongleur|comique|saltimbanque|montreur de lanterne|diseuse de bonne aventure)\b/ },
  { titre: 'Enseignant', motif: /^(sous-)?(instituteur|institutrice|enseignant|enseignante|professeur|maitre d['’]ecole|maitre de musique|directeur d['’]ecole|directrice d['’]ecole|recteur d['’]ecole|ondrwijzeres|ondrwijzer)\b/ },
  { titre: 'Postier', motif: /^(facteur( des postes)?|redacteur des postes|telegraphiste|poseur de telegraphes|employee? des postes)$/ },
  { titre: 'Douanier', motif: /\bdouanes?\b/ },
  { titre: 'Agent de la force publique', motif: /^(gendarme|agent de police|sergent de ville)\b/ },
  { titre: 'Garde', motif: /^garde\b/ },
  { titre: 'Militaire', motif: /^(militaire|soldat|officier|sous-officier|capitaine|lieutenant|sous-lieutenant|premier lieutenant|lieutenant-colonel|general|general-major|cuirassier|milicien|brigadier trompette|tambour au corps|maitre-artilleur|colonel|commandant|caporal|sergent|sergeant)\b/ },
  { titre: 'Charretier', motif: /^(charretier|charretiere|cocher|cochere|voiturier|conducteur de chevaux|charton|palefrenier)\b/ },
  { titre: 'Boulanger', motif: /^(boulanger|boulangere|garcon boulanger|mitron|patissier|ouvrier patissier|ouvrier boulanger|garcon patissier|confiseur|ouvrier confiseur)\b/ },
  { titre: 'Boucher', motif: /^(boucher|bouchere|marchand boucher|tripier|charcutier|charcutiere)\b/ },
  { titre: 'Cabaretier', motif: /^(cabaretier|cabaretiere|caberetier|aubergiste|cafetier|cafetiere|debitan(t|te)|hotelier|hoteliere|tavernier|brouwer-herbergier|herbergierster|restaurateur|restauratrice|marchand de bieres?|brasseur-cabaretier)\b/ },
  { titre: 'Mineur', motif: /^(houilleu(r|se)|mineur|ouvrier mineur|ouvrier houilleur|ouvriere houilleuse|tireur de (mine|charbon)|abatteur|chef porion|porion|maitre de fosse|employee? de charbonnage|garde de houillere|entrepreneur des puits|derocheur)\b/ },
  { titre: 'Fileur', motif: /^(fileu(r|se)|ouvriere? de filature|ourdisseu(r|se)|devideuse|bobineuse|etirageuse|filtier)\b/ },
  { titre: 'Tisserand', motif: /^(tisserand|tisserande|tisseur|tixier|serger|maitre serger)\b/ },
  { titre: 'Passementier', motif: /^(ouvriere?[ -])?(passementi(er|ere)|rubanier|rubannier)\b/ },
  { titre: 'Couturière', motif: /^(ouvriere? )?(couturiere|lingere|corsetiere|giletiere|culottiere|cravatt?iere|casquetiere|casqietiere|modiste|tricoteuse|gainiere|gantiere|confectionneuse|formeuse de coiffes)\b/ },
  { titre: 'Blanchisseur', motif: /^(ouvriere? |maitre )?(blanchisseu(r|se)|lavandiere|repasseu(r|se))\b/ },
  { titre: 'Maçon', motif: /^(macon|maon|ouvrier macon|aide macon|maitre macon|plafonneur|platrier|badigeonneur|paveur|tailleur de pierres?)\b/ },
  { titre: 'Couvreur', motif: /^(couvreur|couvreuse|ardoisier|maitre ardoisier|maitre couvreur|compagnon couvreur|ouvrier couvreur|ouvrier ardoisier)\b/ },
  { titre: 'Charpentier', motif: /^(charpentier|ouvrier charpentier|maitre charpentier|charpentier de bateaux|constructeur de bateaux)\b/ },
  { titre: 'Menuisier', motif: /^(menuisier|ouvrier menuisier|ebeniste|ouvrier ebeniste|maitre ebeniste|garcon ebeniste|faiseur de chaises|rempailleur de chaises|chaisier|chaisiere|ouvrier chaisier|ouvrier faiseur de chaises|fabricant de chaises|fabricant de meubles|fabriquant de meubles)\b/ },
  { titre: 'Forgeron', motif: /^(forgeron|ouvrier forgeron|forgeron d'art|mecanicien forgeron|marechal|marechal ferrant|marechal-ferrant|ferronnier|serrurier|ouvrier serrurier|cloutier)$/ },
  { titre: 'Mécanicien', motif: /^(mecanicien|mecanicienne|ajusteur|ajusteur mecanicien|ouvrier mecanicien|ouvrier ajusteur|ouvrier ajusteur mecanicien)$/ },
  { titre: 'Cordonnier', motif: /^(ouvriere? |maitre |garcon )?(cordonnier|bottier|savetier|chausseur|piqueu(r|se)|bordeu(r|se)|coupeur de chaussures|fabricant de chaussures|galochier|appreteuse en chaussures)\b/ },
  { titre: 'Imprimeur', motif: /^(ouvrier |maitre |assistant )?(imprimeur|typographe|lithographe)\b/ },
  { titre: 'Verrier', motif: /^(ouvriere? )?(verrier|vitrier|miroitier|etaineur de glaces)\b|^ouvriere de verrerie/ },
  { titre: 'Relieur', motif: /^(ouvriere? )?(relieu(r|se)|brocheu(r|se))\b/ },
  { titre: 'Clergé', motif: /^(pretre|cure|pasteur|chapelain|sacristain|marguillier|protonotaire apostolique|religieux|religieuse|congreganiste|archeveque|eveque|chanoine|chanoinesse|abbesse)\b/ },
  { titre: 'Tailleur', motif: /^(ouvrier |ouvriere |maitre |patron )?(tailleur|tailleuse)( d['’]habits)?$/ },
  { titre: 'Employé', motif: /^(employee?|commis|agent communal|agent municipal|agent d['’]assurances|agent d['’]affaires|agent de banque|agent en assurances|sous[- ]magasinier|magasinier|magasiniere|encaisseur|releveur encaisseur|caissier|caissiere|secretaire communal|secretaire|comptable|clerc)\b/ },
]

/** Le regroupement d'un libellé, ou rien. Les titres suivis d'un lieu ne sont jamais regroupés. */
export function regroupementDe(libelle: string): { cle: string; titre: string } | undefined {
  if (titreAvecComplement(libelle)) return undefined
  const f = formeCle(libelle)
  const r = REGROUPEMENTS.find((x) => x.motif.test(f))
  return r ? { cle: 'g:' + formeCle(r.titre).replace(/\s+/g, '-'), titre: r.titre } : undefined
}
