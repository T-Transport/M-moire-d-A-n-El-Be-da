// Authentic OpenStreetMap perimeter (way/71149848) & 103 visible Carré blocks
// extracted directly from the real internal alley grid of Cimetière d'Aïn El Beïda, Oran.
export const CEMETERY_CENTER: [number, number] = [35.6608, -0.6612];
export const CEMETERY_DEFAULT_ZOOM = 17;

export const CEMETERY_PERIMETER: [number, number][] = [[35.659366,-0.64981],[35.659418,-0.649724],[35.660011,-0.650497],[35.660796,-0.651741],[35.662591,-0.648201],[35.662696,-0.648297],[35.663196,-0.653402],[35.663399,-0.656384],[35.66379,-0.657368],[35.663093,-0.657437],[35.663248,-0.659312],[35.663396,-0.660458],[35.663434,-0.661057],[35.663402,-0.66262],[35.663603,-0.663286],[35.663742,-0.663865],[35.663149,-0.664594],[35.663167,-0.665367],[35.663236,-0.665464],[35.662365,-0.665989],[35.662095,-0.666107],[35.662121,-0.666461],[35.659122,-0.667899],[35.657178,-0.668897],[35.656341,-0.66953],[35.656193,-0.669669],[35.656219,-0.669219],[35.656254,-0.668714],[35.656237,-0.668468],[35.656324,-0.668135],[35.656568,-0.667674],[35.656594,-0.667019],[35.656951,-0.666225],[35.657239,-0.665753],[35.657178,-0.665249],[35.657239,-0.664916],[35.657074,-0.66438],[35.658372,-0.65791],[35.658782,-0.655175],[35.659096,-0.654145],[35.659148,-0.65319],[35.659305,-0.652696],[35.65975,-0.652407],[35.659723,-0.651709],[35.659828,-0.651119],[35.659671,-0.650454],[35.659445,-0.650035],[35.659366,-0.64981]];

export type CemeterySector = "Zone Ouest" | "Zone Centre" | "Zone Est";

export interface CemeteryZone {
  id: string;
  code: string;
  name: string;
  sector: CemeterySector;
  subtitle: string;
  color: string;
  fillColor: string;
  center: [number, number];
  coordinates: [number, number][];
}

export const CEMETERY_ZONES: CemeteryZone[] = [
  {
    "id": "carre-01",
    "code": "01",
    "name": "Carré 01",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 696 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.662464,
      -0.665007
    ],
    "coordinates": [
      [
        35.662009,
        -0.665366
      ],
      [
        35.661953,
        -0.664777
      ],
      [
        35.662917,
        -0.664658
      ],
      [
        35.662978,
        -0.665228
      ]
    ]
  },
  {
    "id": "carre-02",
    "code": "02",
    "name": "Carré 02",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 857 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.662405,
      -0.664418
    ],
    "coordinates": [
      [
        35.662917,
        -0.664658
      ],
      [
        35.661953,
        -0.664777
      ],
      [
        35.661896,
        -0.664177
      ],
      [
        35.662854,
        -0.664059
      ]
    ]
  },
  {
    "id": "carre-03",
    "code": "03",
    "name": "Carré 03",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 874 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.662344,
      -0.663815
    ],
    "coordinates": [
      [
        35.661836,
        -0.663556
      ],
      [
        35.662791,
        -0.66347
      ],
      [
        35.662854,
        -0.664059
      ],
      [
        35.661896,
        -0.664177
      ]
    ]
  },
  {
    "id": "carre-04",
    "code": "04",
    "name": "Carré 04",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 764 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.662278,
      -0.663161
    ],
    "coordinates": [
      [
        35.661836,
        -0.663556
      ],
      [
        35.66177,
        -0.662858
      ],
      [
        35.662716,
        -0.662762
      ],
      [
        35.662791,
        -0.66347
      ]
    ]
  },
  {
    "id": "carre-05",
    "code": "05",
    "name": "Carré 05",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~7 168 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.661557,
      -0.665798
    ],
    "coordinates": [
      [
        35.661039,
        -0.665505
      ],
      [
        35.662009,
        -0.665366
      ],
      [
        35.662077,
        -0.666086
      ],
      [
        35.661105,
        -0.666236
      ]
    ]
  },
  {
    "id": "carre-06",
    "code": "06",
    "name": "Carré 06",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 724 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.661498,
      -0.665144
    ],
    "coordinates": [
      [
        35.661039,
        -0.665505
      ],
      [
        35.66099,
        -0.664927
      ],
      [
        35.661953,
        -0.664777
      ],
      [
        35.662009,
        -0.665366
      ]
    ]
  },
  {
    "id": "carre-07",
    "code": "07",
    "name": "Carré 07",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 985 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.661442,
      -0.664548
    ],
    "coordinates": [
      [
        35.661953,
        -0.664777
      ],
      [
        35.66099,
        -0.664927
      ],
      [
        35.660929,
        -0.664308
      ],
      [
        35.661896,
        -0.664177
      ]
    ]
  },
  {
    "id": "carre-08",
    "code": "08",
    "name": "Carré 08",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 971 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.661383,
      -0.663939
    ],
    "coordinates": [
      [
        35.66087,
        -0.663716
      ],
      [
        35.661836,
        -0.663556
      ],
      [
        35.661896,
        -0.664177
      ],
      [
        35.660929,
        -0.664308
      ]
    ]
  },
  {
    "id": "carre-09",
    "code": "09",
    "name": "Carré 09",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 942 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.661317,
      -0.663287
    ],
    "coordinates": [
      [
        35.66087,
        -0.663716
      ],
      [
        35.660791,
        -0.663016
      ],
      [
        35.66177,
        -0.662858
      ],
      [
        35.661836,
        -0.663556
      ]
    ]
  },
  {
    "id": "carre-10",
    "code": "10",
    "name": "Carré 10",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~7 052 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660596,
      -0.66594
    ],
    "coordinates": [
      [
        35.660089,
        -0.665647
      ],
      [
        35.661039,
        -0.665505
      ],
      [
        35.661105,
        -0.666236
      ],
      [
        35.660151,
        -0.666373
      ]
    ]
  },
  {
    "id": "carre-11",
    "code": "11",
    "name": "Carré 11",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 623 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660538,
      -0.665285
    ],
    "coordinates": [
      [
        35.660089,
        -0.665647
      ],
      [
        35.660034,
        -0.665063
      ],
      [
        35.66099,
        -0.664927
      ],
      [
        35.661039,
        -0.665505
      ]
    ]
  },
  {
    "id": "carre-12",
    "code": "12",
    "name": "Carré 12",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 941 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660483,
      -0.664689
    ],
    "coordinates": [
      [
        35.66099,
        -0.664927
      ],
      [
        35.660034,
        -0.665063
      ],
      [
        35.659979,
        -0.664458
      ],
      [
        35.660929,
        -0.664308
      ]
    ]
  },
  {
    "id": "carre-13",
    "code": "13",
    "name": "Carré 13",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 721 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660428,
      -0.664085
    ],
    "coordinates": [
      [
        35.659934,
        -0.663856
      ],
      [
        35.66087,
        -0.663716
      ],
      [
        35.660929,
        -0.664308
      ],
      [
        35.659979,
        -0.664458
      ]
    ]
  },
  {
    "id": "carre-14",
    "code": "14",
    "name": "Carré 14",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 773 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660365,
      -0.663429
    ],
    "coordinates": [
      [
        35.659934,
        -0.663856
      ],
      [
        35.659865,
        -0.663127
      ],
      [
        35.660791,
        -0.663016
      ],
      [
        35.66087,
        -0.663716
      ]
    ]
  },
  {
    "id": "carre-15",
    "code": "15",
    "name": "Carré 15",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~17 733 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.660704,
      -0.662516
    ],
    "coordinates": [
      [
        35.660791,
        -0.663016
      ],
      [
        35.659865,
        -0.663127
      ],
      [
        35.659782,
        -0.662266
      ],
      [
        35.66002,
        -0.662192
      ],
      [
        35.660935,
        -0.662051
      ],
      [
        35.661671,
        -0.661937
      ],
      [
        35.66177,
        -0.662858
      ],
      [
        35.660791,
        -0.663016
      ],
      [
        35.660708,
        -0.66218
      ]
    ]
  },
  {
    "id": "carre-16",
    "code": "16",
    "name": "Carré 16",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 909 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659652,
      -0.66608
    ],
    "coordinates": [
      [
        35.659149,
        -0.665788
      ],
      [
        35.660089,
        -0.665647
      ],
      [
        35.660151,
        -0.666373
      ],
      [
        35.659219,
        -0.666512
      ]
    ]
  },
  {
    "id": "carre-17",
    "code": "17",
    "name": "Carré 17",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 535 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659592,
      -0.665427
    ],
    "coordinates": [
      [
        35.659149,
        -0.665788
      ],
      [
        35.659097,
        -0.665212
      ],
      [
        35.660034,
        -0.665063
      ],
      [
        35.660089,
        -0.665647
      ]
    ]
  },
  {
    "id": "carre-18",
    "code": "18",
    "name": "Carré 18",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 830 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659539,
      -0.664831
    ],
    "coordinates": [
      [
        35.660034,
        -0.665063
      ],
      [
        35.659097,
        -0.665212
      ],
      [
        35.659046,
        -0.66459
      ],
      [
        35.659979,
        -0.664458
      ]
    ]
  },
  {
    "id": "carre-19",
    "code": "19",
    "name": "Carré 19",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 754 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659488,
      -0.664222
    ],
    "coordinates": [
      [
        35.658991,
        -0.663983
      ],
      [
        35.659934,
        -0.663856
      ],
      [
        35.659979,
        -0.664458
      ],
      [
        35.659046,
        -0.66459
      ]
    ]
  },
  {
    "id": "carre-20",
    "code": "20",
    "name": "Carré 20",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 976 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659427,
      -0.663557
    ],
    "coordinates": [
      [
        35.658991,
        -0.663983
      ],
      [
        35.658917,
        -0.663262
      ],
      [
        35.659865,
        -0.663127
      ],
      [
        35.659934,
        -0.663856
      ]
    ]
  },
  {
    "id": "carre-21",
    "code": "21",
    "name": "Carré 21",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 978 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.658783,
      -0.666889
    ],
    "coordinates": [
      [
        35.658346,
        -0.667277
      ],
      [
        35.658287,
        -0.666636
      ],
      [
        35.659219,
        -0.666512
      ],
      [
        35.659281,
        -0.667131
      ]
    ]
  },
  {
    "id": "carre-22",
    "code": "22",
    "name": "Carré 22",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 833 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.658717,
      -0.666215
    ],
    "coordinates": [
      [
        35.658212,
        -0.665924
      ],
      [
        35.659149,
        -0.665788
      ],
      [
        35.659219,
        -0.666512
      ],
      [
        35.658287,
        -0.666636
      ]
    ]
  },
  {
    "id": "carre-23",
    "code": "23",
    "name": "Carré 23",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 536 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.658655,
      -0.665564
    ],
    "coordinates": [
      [
        35.658212,
        -0.665924
      ],
      [
        35.658162,
        -0.665335
      ],
      [
        35.659097,
        -0.665212
      ],
      [
        35.659149,
        -0.665788
      ]
    ]
  },
  {
    "id": "carre-24",
    "code": "24",
    "name": "Carré 24",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 829 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.658601,
      -0.664969
    ],
    "coordinates": [
      [
        35.659097,
        -0.665212
      ],
      [
        35.658162,
        -0.665335
      ],
      [
        35.658099,
        -0.664739
      ],
      [
        35.659046,
        -0.66459
      ]
    ]
  },
  {
    "id": "carre-25",
    "code": "25",
    "name": "Carré 25",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~8 216 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.659271,
      -0.662698
    ],
    "coordinates": [
      [
        35.659865,
        -0.663127
      ],
      [
        35.658917,
        -0.663262
      ],
      [
        35.658821,
        -0.662428
      ],
      [
        35.65897,
        -0.662408
      ],
      [
        35.659782,
        -0.662266
      ]
    ]
  },
  {
    "id": "carre-26",
    "code": "26",
    "name": "Carré 26",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 629 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657911,
      -0.667625
    ],
    "coordinates": [
      [
        35.657409,
        -0.66739
      ],
      [
        35.658346,
        -0.667277
      ],
      [
        35.658425,
        -0.667878
      ],
      [
        35.657462,
        -0.667957
      ]
    ]
  },
  {
    "id": "carre-27",
    "code": "27",
    "name": "Carré 27",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 889 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.658544,
      -0.66436
    ],
    "coordinates": [
      [
        35.65804,
        -0.664127
      ],
      [
        35.658991,
        -0.663983
      ],
      [
        35.659046,
        -0.66459
      ],
      [
        35.658099,
        -0.664739
      ]
    ]
  },
  {
    "id": "carre-28",
    "code": "28",
    "name": "Carré 28",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 988 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.65848,
      -0.663693
    ],
    "coordinates": [
      [
        35.65804,
        -0.664127
      ],
      [
        35.65797,
        -0.663401
      ],
      [
        35.658917,
        -0.663262
      ],
      [
        35.658991,
        -0.663983
      ]
    ]
  },
  {
    "id": "carre-29",
    "code": "29",
    "name": "Carré 29",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~7 990 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.6584,
      -0.662914
    ],
    "coordinates": [
      [
        35.658917,
        -0.663262
      ],
      [
        35.65797,
        -0.663401
      ],
      [
        35.657893,
        -0.662563
      ],
      [
        35.658821,
        -0.662428
      ]
    ]
  },
  {
    "id": "carre-30",
    "code": "30",
    "name": "Carré 30",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 025 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657846,
      -0.667019
    ],
    "coordinates": [
      [
        35.657409,
        -0.66739
      ],
      [
        35.65734,
        -0.666772
      ],
      [
        35.658287,
        -0.666636
      ],
      [
        35.658346,
        -0.667277
      ]
    ]
  },
  {
    "id": "carre-31",
    "code": "31",
    "name": "Carré 31",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~6 895 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657782,
      -0.666341
    ],
    "coordinates": [
      [
        35.657288,
        -0.666033
      ],
      [
        35.658212,
        -0.665924
      ],
      [
        35.658287,
        -0.666636
      ],
      [
        35.65734,
        -0.666772
      ]
    ]
  },
  {
    "id": "carre-32",
    "code": "32",
    "name": "Carré 32",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 470 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657725,
      -0.665687
    ],
    "coordinates": [
      [
        35.657288,
        -0.666033
      ],
      [
        35.657237,
        -0.665455
      ],
      [
        35.658162,
        -0.665335
      ],
      [
        35.658212,
        -0.665924
      ]
    ]
  },
  {
    "id": "carre-33",
    "code": "33",
    "name": "Carré 33",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 407 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657537,
      -0.66509
    ],
    "coordinates": [
      [
        35.658162,
        -0.665335
      ],
      [
        35.657237,
        -0.665455
      ],
      [
        35.657204,
        -0.66526
      ],
      [
        35.657265,
        -0.664895
      ],
      [
        35.657254,
        -0.664857
      ],
      [
        35.658099,
        -0.664739
      ]
    ]
  },
  {
    "id": "carre-34",
    "code": "34",
    "name": "Carré 34",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 758 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657528,
      -0.664467
    ],
    "coordinates": [
      [
        35.657141,
        -0.664221
      ],
      [
        35.65804,
        -0.664127
      ],
      [
        35.658099,
        -0.664739
      ],
      [
        35.657254,
        -0.664857
      ],
      [
        35.657108,
        -0.664391
      ]
    ]
  },
  {
    "id": "carre-35",
    "code": "35",
    "name": "Carré 35",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~5 755 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657609,
      -0.66381
    ],
    "coordinates": [
      [
        35.657141,
        -0.664221
      ],
      [
        35.657283,
        -0.663492
      ],
      [
        35.65797,
        -0.663401
      ],
      [
        35.65804,
        -0.664127
      ]
    ]
  },
  {
    "id": "carre-36",
    "code": "36",
    "name": "Carré 36",
    "sector": "Zone Ouest",
    "subtitle": "Zone Ouest · ~4 668 m²",
    "color": "#14532D",
    "fillColor": "#166534",
    "center": [
      35.657646,
      -0.663035
    ],
    "coordinates": [
      [
        35.65797,
        -0.663401
      ],
      [
        35.657283,
        -0.663492
      ],
      [
        35.65744,
        -0.662685
      ],
      [
        35.657893,
        -0.662563
      ]
    ]
  },
  {
    "id": "carre-37",
    "code": "37",
    "name": "Carré 37",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 918 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.663009,
      -0.66139
    ],
    "coordinates": [
      [
        35.663472,
        -0.660979
      ],
      [
        35.663411,
        -0.661666
      ],
      [
        35.662613,
        -0.661796
      ],
      [
        35.662542,
        -0.661119
      ]
    ]
  },
  {
    "id": "carre-38",
    "code": "38",
    "name": "Carré 38",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 702 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662973,
      -0.660698
    ],
    "coordinates": [
      [
        35.663411,
        -0.660271
      ],
      [
        35.663472,
        -0.660979
      ],
      [
        35.662542,
        -0.661119
      ],
      [
        35.662467,
        -0.660423
      ]
    ]
  },
  {
    "id": "carre-39",
    "code": "39",
    "name": "Carré 39",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 022 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.6629,
      -0.659982
    ],
    "coordinates": [
      [
        35.663332,
        -0.659541
      ],
      [
        35.663411,
        -0.660271
      ],
      [
        35.662467,
        -0.660423
      ],
      [
        35.66239,
        -0.659693
      ]
    ]
  },
  {
    "id": "carre-40",
    "code": "40",
    "name": "Carré 40",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 909 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662822,
      -0.659258
    ],
    "coordinates": [
      [
        35.663254,
        -0.658822
      ],
      [
        35.663332,
        -0.659541
      ],
      [
        35.66239,
        -0.659693
      ],
      [
        35.662314,
        -0.658974
      ]
    ]
  },
  {
    "id": "carre-41",
    "code": "41",
    "name": "Carré 41",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 646 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662748,
      -0.658552
    ],
    "coordinates": [
      [
        35.663254,
        -0.658822
      ],
      [
        35.662314,
        -0.658974
      ],
      [
        35.66224,
        -0.658277
      ],
      [
        35.663184,
        -0.658136
      ]
    ]
  },
  {
    "id": "carre-42",
    "code": "42",
    "name": "Carré 42",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 566 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662667,
      -0.65786
    ],
    "coordinates": [
      [
        35.662164,
        -0.657567
      ],
      [
        35.663079,
        -0.657462
      ],
      [
        35.663184,
        -0.658136
      ],
      [
        35.66224,
        -0.658277
      ]
    ]
  },
  {
    "id": "carre-43",
    "code": "43",
    "name": "Carré 43",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~9 057 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662107,
      -0.662255
    ],
    "coordinates": [
      [
        35.66177,
        -0.662858
      ],
      [
        35.661671,
        -0.661937
      ],
      [
        35.661763,
        -0.661923
      ],
      [
        35.662613,
        -0.661796
      ],
      [
        35.662716,
        -0.662762
      ]
    ]
  },
  {
    "id": "carre-44",
    "code": "44",
    "name": "Carré 44",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 836 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662153,
      -0.661522
    ],
    "coordinates": [
      [
        35.662542,
        -0.661119
      ],
      [
        35.662613,
        -0.661796
      ],
      [
        35.661763,
        -0.661923
      ],
      [
        35.661696,
        -0.66125
      ]
    ]
  },
  {
    "id": "carre-45",
    "code": "45",
    "name": "Carré 45",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 958 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662083,
      -0.660838
    ],
    "coordinates": [
      [
        35.662467,
        -0.660423
      ],
      [
        35.662542,
        -0.661119
      ],
      [
        35.661696,
        -0.66125
      ],
      [
        35.661626,
        -0.660561
      ]
    ]
  },
  {
    "id": "carre-46",
    "code": "46",
    "name": "Carré 46",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 206 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.662009,
      -0.66013
    ],
    "coordinates": [
      [
        35.66239,
        -0.659693
      ],
      [
        35.662467,
        -0.660423
      ],
      [
        35.661626,
        -0.660561
      ],
      [
        35.661554,
        -0.659842
      ]
    ]
  },
  {
    "id": "carre-47",
    "code": "47",
    "name": "Carré 47",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 172 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661935,
      -0.659405
    ],
    "coordinates": [
      [
        35.662314,
        -0.658974
      ],
      [
        35.66239,
        -0.659693
      ],
      [
        35.661554,
        -0.659842
      ],
      [
        35.661481,
        -0.659113
      ]
    ]
  },
  {
    "id": "carre-48",
    "code": "48",
    "name": "Carré 48",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 007 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661861,
      -0.658689
    ],
    "coordinates": [
      [
        35.662314,
        -0.658974
      ],
      [
        35.661481,
        -0.659113
      ],
      [
        35.661408,
        -0.658393
      ],
      [
        35.66224,
        -0.658277
      ]
    ]
  },
  {
    "id": "carre-49",
    "code": "49",
    "name": "Carré 49",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 196 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661781,
      -0.657974
    ],
    "coordinates": [
      [
        35.662164,
        -0.657567
      ],
      [
        35.66224,
        -0.658277
      ],
      [
        35.661408,
        -0.658393
      ],
      [
        35.661311,
        -0.657658
      ]
    ]
  },
  {
    "id": "carre-50",
    "code": "50",
    "name": "Carré 50",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 655 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661388,
      -0.661708
    ],
    "coordinates": [
      [
        35.661671,
        -0.661937
      ],
      [
        35.660935,
        -0.662051
      ],
      [
        35.660872,
        -0.66138
      ],
      [
        35.661696,
        -0.66125
      ],
      [
        35.661763,
        -0.661923
      ]
    ]
  },
  {
    "id": "carre-51",
    "code": "51",
    "name": "Carré 51",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 831 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661247,
      -0.660969
    ],
    "coordinates": [
      [
        35.661626,
        -0.660561
      ],
      [
        35.661696,
        -0.66125
      ],
      [
        35.660872,
        -0.66138
      ],
      [
        35.660795,
        -0.660685
      ]
    ]
  },
  {
    "id": "carre-52",
    "code": "52",
    "name": "Carré 52",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 091 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661173,
      -0.660265
    ],
    "coordinates": [
      [
        35.661554,
        -0.659842
      ],
      [
        35.661626,
        -0.660561
      ],
      [
        35.660795,
        -0.660685
      ],
      [
        35.660716,
        -0.659973
      ]
    ]
  },
  {
    "id": "carre-53",
    "code": "53",
    "name": "Carré 53",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 248 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661097,
      -0.659543
    ],
    "coordinates": [
      [
        35.661481,
        -0.659113
      ],
      [
        35.661554,
        -0.659842
      ],
      [
        35.660716,
        -0.659973
      ],
      [
        35.660638,
        -0.659244
      ]
    ]
  },
  {
    "id": "carre-54",
    "code": "54",
    "name": "Carré 54",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 357 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.661022,
      -0.658808
    ],
    "coordinates": [
      [
        35.661481,
        -0.659113
      ],
      [
        35.660638,
        -0.659244
      ],
      [
        35.660561,
        -0.658484
      ],
      [
        35.661408,
        -0.658393
      ]
    ]
  },
  {
    "id": "carre-55",
    "code": "55",
    "name": "Carré 55",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 143 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660943,
      -0.658077
    ],
    "coordinates": [
      [
        35.660491,
        -0.657771
      ],
      [
        35.661311,
        -0.657658
      ],
      [
        35.661408,
        -0.658393
      ],
      [
        35.660561,
        -0.658484
      ]
    ]
  },
  {
    "id": "carre-56",
    "code": "56",
    "name": "Carré 56",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 261 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660828,
      -0.657318
    ],
    "coordinates": [
      [
        35.661252,
        -0.65692
      ],
      [
        35.661306,
        -0.657602
      ],
      [
        35.660409,
        -0.657719
      ],
      [
        35.660347,
        -0.657031
      ]
    ]
  },
  {
    "id": "carre-57",
    "code": "57",
    "name": "Carré 57",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 293 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660442,
      -0.661787
    ],
    "coordinates": [
      [
        35.65994,
        -0.661527
      ],
      [
        35.660872,
        -0.66138
      ],
      [
        35.660935,
        -0.662051
      ],
      [
        35.66002,
        -0.662192
      ]
    ]
  },
  {
    "id": "carre-58",
    "code": "58",
    "name": "Carré 58",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 613 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.66037,
      -0.661104
    ],
    "coordinates": [
      [
        35.659872,
        -0.660823
      ],
      [
        35.660795,
        -0.660685
      ],
      [
        35.660872,
        -0.66138
      ],
      [
        35.65994,
        -0.661527
      ]
    ]
  },
  {
    "id": "carre-59",
    "code": "59",
    "name": "Carré 59",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 647 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660296,
      -0.6604
    ],
    "coordinates": [
      [
        35.659801,
        -0.660117
      ],
      [
        35.660716,
        -0.659973
      ],
      [
        35.660795,
        -0.660685
      ],
      [
        35.659872,
        -0.660823
      ]
    ]
  },
  {
    "id": "carre-60",
    "code": "60",
    "name": "Carré 60",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 820 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660219,
      -0.65968
    ],
    "coordinates": [
      [
        35.659723,
        -0.659386
      ],
      [
        35.660638,
        -0.659244
      ],
      [
        35.660716,
        -0.659973
      ],
      [
        35.659801,
        -0.660117
      ]
    ]
  },
  {
    "id": "carre-61",
    "code": "61",
    "name": "Carré 61",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 274 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660142,
      -0.658924
    ],
    "coordinates": [
      [
        35.659645,
        -0.658583
      ],
      [
        35.660561,
        -0.658484
      ],
      [
        35.660638,
        -0.659244
      ],
      [
        35.659723,
        -0.659386
      ]
    ]
  },
  {
    "id": "carre-62",
    "code": "62",
    "name": "Carré 62",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 625 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.660066,
      -0.658179
    ],
    "coordinates": [
      [
        35.659566,
        -0.657877
      ],
      [
        35.660491,
        -0.657771
      ],
      [
        35.660561,
        -0.658484
      ],
      [
        35.659645,
        -0.658583
      ]
    ]
  },
  {
    "id": "carre-63",
    "code": "63",
    "name": "Carré 63",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 478 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.659525,
      -0.662017
    ],
    "coordinates": [
      [
        35.65994,
        -0.661527
      ],
      [
        35.66002,
        -0.662192
      ],
      [
        35.659782,
        -0.662266
      ],
      [
        35.65897,
        -0.662408
      ],
      [
        35.658912,
        -0.66169
      ]
    ]
  },
  {
    "id": "carre-64",
    "code": "64",
    "name": "Carré 64",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 459 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.65939,
      -0.661254
    ],
    "coordinates": [
      [
        35.659872,
        -0.660823
      ],
      [
        35.65994,
        -0.661527
      ],
      [
        35.658912,
        -0.66169
      ],
      [
        35.658834,
        -0.660978
      ]
    ]
  },
  {
    "id": "carre-65",
    "code": "65",
    "name": "Carré 65",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~6 183 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.65993,
      -0.657426
    ],
    "coordinates": [
      [
        35.659509,
        -0.657816
      ],
      [
        35.659456,
        -0.65714
      ],
      [
        35.660347,
        -0.657031
      ],
      [
        35.660409,
        -0.657719
      ]
    ]
  },
  {
    "id": "carre-66",
    "code": "66",
    "name": "Carré 66",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 444 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.659316,
      -0.66055
    ],
    "coordinates": [
      [
        35.659801,
        -0.660117
      ],
      [
        35.659872,
        -0.660823
      ],
      [
        35.658834,
        -0.660978
      ],
      [
        35.658756,
        -0.660281
      ]
    ]
  },
  {
    "id": "carre-67",
    "code": "67",
    "name": "Carré 67",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 800 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.659241,
      -0.659832
    ],
    "coordinates": [
      [
        35.659723,
        -0.659386
      ],
      [
        35.659801,
        -0.660117
      ],
      [
        35.658756,
        -0.660281
      ],
      [
        35.658686,
        -0.659541
      ]
    ]
  },
  {
    "id": "carre-68",
    "code": "68",
    "name": "Carré 68",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~8 729 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.659163,
      -0.659052
    ],
    "coordinates": [
      [
        35.659645,
        -0.658583
      ],
      [
        35.659723,
        -0.659386
      ],
      [
        35.658686,
        -0.659541
      ],
      [
        35.658598,
        -0.658696
      ]
    ]
  },
  {
    "id": "carre-69",
    "code": "69",
    "name": "Carré 69",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 432 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.659171,
      -0.658207
    ],
    "coordinates": [
      [
        35.659566,
        -0.657877
      ],
      [
        35.659645,
        -0.658583
      ],
      [
        35.658598,
        -0.658696
      ],
      [
        35.658529,
        -0.657996
      ],
      [
        35.659515,
        -0.657883
      ]
    ]
  },
  {
    "id": "carre-70",
    "code": "70",
    "name": "Carré 70",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 633 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.658486,
      -0.662195
    ],
    "coordinates": [
      [
        35.657893,
        -0.662563
      ],
      [
        35.657833,
        -0.661888
      ],
      [
        35.658912,
        -0.66169
      ],
      [
        35.65897,
        -0.662408
      ],
      [
        35.658821,
        -0.662428
      ]
    ]
  },
  {
    "id": "carre-71",
    "code": "71",
    "name": "Carré 71",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 903 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.658327,
      -0.661437
    ],
    "coordinates": [
      [
        35.657833,
        -0.661888
      ],
      [
        35.657727,
        -0.661193
      ],
      [
        35.658834,
        -0.660978
      ],
      [
        35.658912,
        -0.66169
      ]
    ]
  },
  {
    "id": "carre-72",
    "code": "72",
    "name": "Carré 72",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~7 228 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.658301,
      -0.660718
    ],
    "coordinates": [
      [
        35.657727,
        -0.661193
      ],
      [
        35.657885,
        -0.660419
      ],
      [
        35.658756,
        -0.660281
      ],
      [
        35.658834,
        -0.660978
      ]
    ]
  },
  {
    "id": "carre-73",
    "code": "73",
    "name": "Carré 73",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~5 756 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.658344,
      -0.659967
    ],
    "coordinates": [
      [
        35.657885,
        -0.660419
      ],
      [
        35.658047,
        -0.659626
      ],
      [
        35.658686,
        -0.659541
      ],
      [
        35.658756,
        -0.660281
      ]
    ]
  },
  {
    "id": "carre-74",
    "code": "74",
    "name": "Carré 74",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~4 387 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.65839,
      -0.659147
    ],
    "coordinates": [
      [
        35.658047,
        -0.659626
      ],
      [
        35.65823,
        -0.658725
      ],
      [
        35.658598,
        -0.658696
      ],
      [
        35.658686,
        -0.659541
      ]
    ]
  },
  {
    "id": "carre-75",
    "code": "75",
    "name": "Carré 75",
    "sector": "Zone Centre",
    "subtitle": "Zone Centre · ~1 827 m²",
    "color": "#1E3A8A",
    "fillColor": "#1D4ED8",
    "center": [
      35.658433,
      -0.658361
    ],
    "coordinates": [
      [
        35.65823,
        -0.658725
      ],
      [
        35.658372,
        -0.658029
      ],
      [
        35.658529,
        -0.657996
      ],
      [
        35.658598,
        -0.658696
      ]
    ]
  },
  {
    "id": "carre-76",
    "code": "76",
    "name": "Carré 76",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~6 130 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662576,
      -0.657109
    ],
    "coordinates": [
      [
        35.662993,
        -0.656727
      ],
      [
        35.66307,
        -0.657386
      ],
      [
        35.662157,
        -0.657494
      ],
      [
        35.662086,
        -0.656828
      ]
    ]
  },
  {
    "id": "carre-77",
    "code": "77",
    "name": "Carré 77",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 855 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662504,
      -0.656459
    ],
    "coordinates": [
      [
        35.662017,
        -0.656186
      ],
      [
        35.662919,
        -0.656093
      ],
      [
        35.662993,
        -0.656727
      ],
      [
        35.662086,
        -0.656828
      ]
    ]
  },
  {
    "id": "carre-78",
    "code": "78",
    "name": "Carré 78",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~4 695 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662345,
      -0.65583
    ],
    "coordinates": [
      [
        35.662017,
        -0.656186
      ],
      [
        35.66195,
        -0.655552
      ],
      [
        35.662496,
        -0.655487
      ],
      [
        35.662919,
        -0.656093
      ]
    ]
  },
  {
    "id": "carre-79",
    "code": "79",
    "name": "Carré 79",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~7 965 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662454,
      -0.654203
    ],
    "coordinates": [
      [
        35.661873,
        -0.653588
      ],
      [
        35.662637,
        -0.653487
      ],
      [
        35.662853,
        -0.655535
      ]
    ]
  },
  {
    "id": "carre-80",
    "code": "80",
    "name": "Carré 80",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 759 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.6617,
      -0.657211
    ],
    "coordinates": [
      [
        35.661252,
        -0.65692
      ],
      [
        35.662086,
        -0.656828
      ],
      [
        35.662157,
        -0.657494
      ],
      [
        35.661306,
        -0.657602
      ]
    ]
  },
  {
    "id": "carre-81",
    "code": "81",
    "name": "Carré 81",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 376 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661639,
      -0.656553
    ],
    "coordinates": [
      [
        35.6612,
        -0.656277
      ],
      [
        35.662017,
        -0.656186
      ],
      [
        35.662086,
        -0.656828
      ],
      [
        35.661252,
        -0.65692
      ]
    ]
  },
  {
    "id": "carre-82",
    "code": "82",
    "name": "Carré 82",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 176 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.66158,
      -0.655916
    ],
    "coordinates": [
      [
        35.66115,
        -0.655648
      ],
      [
        35.66195,
        -0.655552
      ],
      [
        35.662017,
        -0.656186
      ],
      [
        35.6612,
        -0.656277
      ]
    ]
  },
  {
    "id": "carre-83",
    "code": "83",
    "name": "Carré 83",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 315 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661519,
      -0.655269
    ],
    "coordinates": [
      [
        35.661097,
        -0.654984
      ],
      [
        35.661878,
        -0.654892
      ],
      [
        35.66195,
        -0.655552
      ],
      [
        35.66115,
        -0.655648
      ]
    ]
  },
  {
    "id": "carre-84",
    "code": "84",
    "name": "Carré 84",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~4 923 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661516,
      -0.653919
    ],
    "coordinates": [
      [
        35.660993,
        -0.653679
      ],
      [
        35.661576,
        -0.65362
      ],
      [
        35.661646,
        -0.65369
      ],
      [
        35.661742,
        -0.653851
      ],
      [
        35.66179,
        -0.653974
      ],
      [
        35.661817,
        -0.654263
      ],
      [
        35.661047,
        -0.654355
      ]
    ]
  },
  {
    "id": "carre-85",
    "code": "85",
    "name": "Carré 85",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~6 238 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662085,
      -0.653207
    ],
    "coordinates": [
      [
        35.661662,
        -0.652945
      ],
      [
        35.662558,
        -0.652742
      ],
      [
        35.662637,
        -0.653487
      ],
      [
        35.661873,
        -0.653588
      ],
      [
        35.661696,
        -0.653273
      ]
    ]
  },
  {
    "id": "carre-86",
    "code": "86",
    "name": "Carré 86",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 535 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662078,
      -0.652543
    ],
    "coordinates": [
      [
        35.661594,
        -0.652308
      ],
      [
        35.662498,
        -0.652177
      ],
      [
        35.662558,
        -0.652742
      ],
      [
        35.661662,
        -0.652945
      ]
    ]
  },
  {
    "id": "carre-87",
    "code": "87",
    "name": "Carré 87",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 092 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.662017,
      -0.651966
    ],
    "coordinates": [
      [
        35.661536,
        -0.65176
      ],
      [
        35.662439,
        -0.651619
      ],
      [
        35.662498,
        -0.652177
      ],
      [
        35.661594,
        -0.652308
      ]
    ]
  },
  {
    "id": "carre-88",
    "code": "88",
    "name": "Carré 88",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 929 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661954,
      -0.651367
    ],
    "coordinates": [
      [
        35.661468,
        -0.651114
      ],
      [
        35.662371,
        -0.650977
      ],
      [
        35.662439,
        -0.651619
      ],
      [
        35.661536,
        -0.65176
      ]
    ]
  },
  {
    "id": "carre-89",
    "code": "89",
    "name": "Carré 89",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 293 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661846,
      -0.650752
    ],
    "coordinates": [
      [
        35.661442,
        -0.650868
      ],
      [
        35.661646,
        -0.650461
      ],
      [
        35.662304,
        -0.650338
      ],
      [
        35.662371,
        -0.650977
      ],
      [
        35.661468,
        -0.651114
      ]
    ]
  },
  {
    "id": "carre-90",
    "code": "90",
    "name": "Carré 90",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~3 326 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.66205,
      -0.65005
    ],
    "coordinates": [
      [
        35.662304,
        -0.650338
      ],
      [
        35.661646,
        -0.650461
      ],
      [
        35.662199,
        -0.64935
      ]
    ]
  },
  {
    "id": "carre-91",
    "code": "91",
    "name": "Carré 91",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 874 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660775,
      -0.656653
    ],
    "coordinates": [
      [
        35.6612,
        -0.656277
      ],
      [
        35.661252,
        -0.65692
      ],
      [
        35.660347,
        -0.657031
      ],
      [
        35.660303,
        -0.656386
      ]
    ]
  },
  {
    "id": "carre-92",
    "code": "92",
    "name": "Carré 92",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~4 942 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.66146,
      -0.654623
    ],
    "coordinates": [
      [
        35.661047,
        -0.654355
      ],
      [
        35.661817,
        -0.654263
      ],
      [
        35.661878,
        -0.654892
      ],
      [
        35.661097,
        -0.654984
      ]
    ]
  },
  {
    "id": "carre-93",
    "code": "93",
    "name": "Carré 93",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~4 890 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661479,
      -0.652434
    ],
    "coordinates": [
      [
        35.661536,
        -0.65176
      ],
      [
        35.661594,
        -0.652308
      ],
      [
        35.661662,
        -0.652945
      ],
      [
        35.661696,
        -0.653273
      ],
      [
        35.660905,
        -0.651882
      ]
    ]
  },
  {
    "id": "carre-94",
    "code": "94",
    "name": "Carré 94",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~2 883 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.661338,
      -0.651406
    ],
    "coordinates": [
      [
        35.661442,
        -0.650868
      ],
      [
        35.661468,
        -0.651114
      ],
      [
        35.661536,
        -0.65176
      ],
      [
        35.660905,
        -0.651882
      ]
    ]
  },
  {
    "id": "carre-95",
    "code": "95",
    "name": "Carré 95",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 738 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660727,
      -0.656015
    ],
    "coordinates": [
      [
        35.66115,
        -0.655648
      ],
      [
        35.6612,
        -0.656277
      ],
      [
        35.660303,
        -0.656386
      ],
      [
        35.660255,
        -0.65575
      ]
    ]
  },
  {
    "id": "carre-96",
    "code": "96",
    "name": "Carré 96",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 976 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660676,
      -0.655369
    ],
    "coordinates": [
      [
        35.661097,
        -0.654984
      ],
      [
        35.66115,
        -0.655648
      ],
      [
        35.660255,
        -0.65575
      ],
      [
        35.660203,
        -0.655096
      ]
    ]
  },
  {
    "id": "carre-97",
    "code": "97",
    "name": "Carré 97",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 726 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660625,
      -0.654723
    ],
    "coordinates": [
      [
        35.661047,
        -0.654355
      ],
      [
        35.661097,
        -0.654984
      ],
      [
        35.660203,
        -0.655096
      ],
      [
        35.660154,
        -0.654458
      ]
    ]
  },
  {
    "id": "carre-98",
    "code": "98",
    "name": "Carré 98",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~6 061 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660574,
      -0.654071
    ],
    "coordinates": [
      [
        35.660993,
        -0.653679
      ],
      [
        35.661047,
        -0.654355
      ],
      [
        35.660154,
        -0.654458
      ],
      [
        35.660103,
        -0.653792
      ]
    ]
  },
  {
    "id": "carre-99",
    "code": "99",
    "name": "Carré 99",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~9 163 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.660563,
      -0.653039
    ],
    "coordinates": [
      [
        35.66008,
        -0.653498
      ],
      [
        35.66077,
        -0.652086
      ],
      [
        35.66087,
        -0.65214
      ],
      [
        35.660993,
        -0.653679
      ],
      [
        35.660103,
        -0.653792
      ]
    ]
  },
  {
    "id": "carre-100",
    "code": "100",
    "name": "Carré 100",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 831 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.659878,
      -0.656763
    ],
    "coordinates": [
      [
        35.659456,
        -0.65714
      ],
      [
        35.659406,
        -0.656496
      ],
      [
        35.660303,
        -0.656386
      ],
      [
        35.660347,
        -0.657031
      ]
    ]
  },
  {
    "id": "carre-101",
    "code": "101",
    "name": "Carré 101",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 821 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.65983,
      -0.656121
    ],
    "coordinates": [
      [
        35.659406,
        -0.656496
      ],
      [
        35.659355,
        -0.655852
      ],
      [
        35.660255,
        -0.65575
      ],
      [
        35.660303,
        -0.656386
      ]
    ]
  },
  {
    "id": "carre-102",
    "code": "102",
    "name": "Carré 102",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~5 915 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.65978,
      -0.655476
    ],
    "coordinates": [
      [
        35.659355,
        -0.655852
      ],
      [
        35.659305,
        -0.655208
      ],
      [
        35.660203,
        -0.655096
      ],
      [
        35.660255,
        -0.65575
      ]
    ]
  },
  {
    "id": "carre-103",
    "code": "103",
    "name": "Carré 103",
    "sector": "Zone Est",
    "subtitle": "Zone Est · ~7 496 m²",
    "color": "#78350F",
    "fillColor": "#92400E",
    "center": [
      35.659831,
      -0.654578
    ],
    "coordinates": [
      [
        35.659305,
        -0.655208
      ],
      [
        35.659297,
        -0.655101
      ],
      [
        35.659926,
        -0.653813
      ],
      [
        35.660103,
        -0.653792
      ],
      [
        35.660154,
        -0.654458
      ],
      [
        35.660203,
        -0.655096
      ]
    ]
  }
];

export const CARRE_OPTIONS: string[] = CEMETERY_ZONES.map((z) => z.name);

export const REGION_BASE_OPTIONS = [
  "Secteur Nord",
  "Secteur Sud",
  "Secteur Est",
  "Secteur Ouest",
  "Secteur Centre",
] as const;

export const ALLEE_OPTIONS = [
  "",
  "Allée 1",
  "Allée 2",
  "Allée 3",
  "Allée 4",
  "Allée A",
  "Allée B",
  "Allée Principale",
] as const;
