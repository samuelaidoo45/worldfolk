// Selected historical frontage surfaces from docs/realism/malam-awudu-source.json.
export const MALAM_AWUDU_SURFACES=[
  {
    "id": "malam-awudu-frontage-grass",
    "kind": "grass",
    "elevation": 0.018,
    "rings": [
      [
        [
          -0.19467949,
          5.5513796
        ],
        [
          -0.19452651,
          5.55127039
        ],
        [
          -0.19452651,
          5.55123197
        ],
        [
          -0.19467949,
          5.55134118
        ],
        [
          -0.19467949,
          5.5513796
        ]
      ]
    ],
    "position": [
      -0.194603,
      5.55127597
    ]
  },
  {
    "id": "malam-awudu-frontage-walk",
    "kind": "paving",
    "elevation": 0.06,
    "rings": [
      [
        [
          -0.19467949,
          5.55134118
        ],
        [
          -0.19452651,
          5.55123197
        ],
        [
          -0.19452651,
          5.55120944
        ],
        [
          -0.19467949,
          5.55131865
        ],
        [
          -0.19467949,
          5.55134118
        ]
      ]
    ],
    "position": [
      -0.194603,
      5.55127597
    ]
  },
  {
    "id": "malam-awudu-frontage-verge",
    "kind": "soil",
    "elevation": 0.022,
    "rings": [
      [
        [
          -0.19465534,
          5.5513014
        ],
        [
          -0.19452651,
          5.55120944
        ],
        [
          -0.19452651,
          5.55119222
        ],
        [
          -0.19465534,
          5.55128947
        ],
        [
          -0.19465534,
          5.5513014
        ]
      ]
    ],
    "position": [
      -0.194603,
      5.55127597
    ]
  }
];
export const MALAM_AWUDU_WALK=MALAM_AWUDU_SURFACES.find(s=>s.kind==='paving');
