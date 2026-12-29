// Textes français de la page d’information. Même structure que info.de.js.
const TERRAIN = 'Office fédéral de topographie swisstopo; Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023). TINITALY, a digital elevation model of Italy with a 10 meters cell size (Version 1.1). Istituto Nazionale di Geofisica e Vulcanologia (INGV). <a href="https://doi.org/10.13127/tinitaly/1.1">https://doi.org/10.13127/tinitaly/1.1</a>; DGM Österreich, geoland.at; DGM1, Bayerische Vermessungsverwaltung – www.geodaten.bayern.de; DGM 1 Baden-Württemberg: LGL, www.lgl-bw.de, dl-de/by-2-0; RGEAlti, Institut National de l’information géographique et forestière, données originales téléchargées sur https://geoservices.ign.fr/rgealti#telechargement5m, mise à jour du juillet 2023';
export default {
  sprache: 'fr-CH', titel: 'À propos de la carte du brouillard', zurueck: 'Vers la carte',
  wechsel: 'DE', wechselTitel: 'Auf Deutsch wechseln',
  einleitung: 'Réglez l’altitude du brouillard. La carte montre les sommets qui en émergent.',
  teile: [
    { titel: 'Comment fonctionne la carte', inhalt: [[
      '<b>Curseur :</b> il fixe la limite supérieure du brouillard entre 300 et 3000 m. Tout ce qui est plus bas est dans le brouillard. Vous pouvez aussi saisir l’altitude.',
      '<b>Triangle :</b> sommet à 100 m ou plus au-dessus du brouillard. <b>Losange :</b> moins de 100 m au-dessus. <b>Cercle :</b> dans le brouillard. C’est toujours l’altitude officielle du sommet qui compte.',
      '<b>Liste :</b> les sommets affichés qui émergent du brouillard, triés par marge ou par distance.',
      '<b>Recherche :</b> elle trouve les sommets et les lieux. Touchez un sommet pour voir sa marge par rapport au brouillard.',
      '<b>Détails de la carte :</b> la carte nationale en gris apparaît quand vous zoomez. Le bouton aux trois couches permet de passer au relief ou de masquer les détails.',
      '<b>Ma position :</b> vous situe sur la carte et calcule les distances depuis cet endroit.',
      '<b>Partager le lien :</b> le lien contient la limite du brouillard et la zone affichée.',
    ]] },
    { titel: 'Limite du brouillard proposée', inhalt: [
      'D’octobre à mars, la carte propose une limite du brouillard. Elle se base sur les prévisions locales de MétéoSuisse, qui indiquent pour environ 5800 points la part de nuages bas dans le ciel. Pour chaque région, la carte cherche l’altitude au-dessus de laquelle ils diminuent nettement.',
      '« Limite du brouillard incertaine » signifie que les données ne montrent pas de limite nette. Il n’y a alors pas de proposition.',
      'Cette valeur est une <b>estimation propre à cette carte</b>, pas une prévision de MétéoSuisse. Elle peut s’écarter de la réalité de quelques centaines de mètres.',
    ] },
    { titel: 'Limites de la carte', inhalt: [[
      'La carte montre partout la même limite du brouillard. En réalité, elle varie d’une vallée à l’autre.',
      'Le terrain est simplifié. Au bord du brouillard, la carte peut s’écarter de la réalité.',
      'La carte ne montre pas les nuages au-dessus du brouillard. Un sommet au-dessus du brouillard n’est donc pas toujours au soleil.',
      'Ne planifiez pas une course avec cette seule carte. Consultez la météo, les webcams et les conditions sur place.',
    ]] },
    { titel: 'Sources et licences des données', inhalt: [
      '<b>Cartes et altitudes : © swisstopo</b>, Office fédéral de topographie. Ces données peuvent être utilisées et modifiées librement si la source est indiquée (<a href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste">conditions d’utilisation, en allemand</a>). Elles ont été triées et simplifiées pour cette carte :',
      ['swissALTIRegio : terrain', 'swissNAMES3D 2026 : sommets et lieux', 'swissTLMRegio 2026 : lacs', 'swissBOUNDARIES3D 2026 : frontière nationale', 'Cartes nationales (gris) et relief swissALTI3D : détails visibles en zoomant, chargés sans modification et affichés en transparence'],
      `Indication complète des sources pour le terrain : <small lang="mul">${TERRAIN}</small>`,
      '<b>Prévisions : source MétéoSuisse</b>, prévisions locales, licence <a href="https://creativecommons.org/licenses/by/4.0/deed.fr">CC BY 4.0</a> (<a href="https://opendatadocs.meteoswiss.ch/general/terms-of-use">conditions d’utilisation, en anglais</a>). La limite du brouillard et les indications sur les nuages sont calculées à partir de ces données.',
      '<b>Logiciel cartographique :</b> MapLibre GL JS, © MapLibre contributors, <a href="lib/maplibre/LICENSE.txt">licence BSD</a>.',
    ] },
    { titel: 'Droit d’auteur et licence de cette carte', inhalt: [
      '© 2026 Tobias Schürer. Le programme et les textes sont sous <a href="LICENSE.txt">licence MIT</a> : vous pouvez les utiliser, les modifier et les transmettre librement, même à des fins commerciales, si la mention du droit d’auteur et de la licence est conservée. Aucune garantie n’est donnée.',
      'Cette licence ne couvre ni les données cartographiques et météorologiques ni MapLibre. Les conditions ci-dessus s’y appliquent.',
      'Cette carte est un projet privé, pas une offre de swisstopo ou de MétéoSuisse.',
    ] },
    { titel: 'Protection des données', inhalt: [[
      'Il n’y a ni compte, ni publicité, ni analyse de vos visites.',
      '<b>Position :</b> elle est utilisée uniquement sur votre appareil et n’est pas transmise. Dans le lien, votre position figure au plus à un kilomètre près environ.',
      '<b>swisstopo :</b> si vous zoomez de près, votre appareil charge les détails directement chez swisstopo. swisstopo voit alors votre adresse internet et la zone affichée, même si vous zoomez à l’endroit où vous êtes. Avec « Détails de la carte : Aucun », rien n’est chargé chez swisstopo.',
      '<b>GitHub :</b> la page est hébergée chez GitHub, qui voit aussi votre adresse internet.',
      '<b>Enregistré sur votre appareil :</b> la langue, la région et les détails de carte choisis.',
    ]] },
    { titel: 'Contact', inhalt: ['Une erreur ou une idée ? Signalez-la sur la <a href="https://github.com/bentoshu/nebelkarte-schweiz/issues">page du projet chez GitHub</a>. Vous y trouverez aussi tout le programme.'] },
  ],
};
