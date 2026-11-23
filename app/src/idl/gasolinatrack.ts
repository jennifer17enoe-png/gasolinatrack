/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/gasolinatrack.json`.
 */
export type Gasolinatrack = {
  "address": "7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2",
  "metadata": {
    "name": "gasolinatrack",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Registro descentralizado de cargas de combustible en Solana"
  },
  "instructions": [
    {
      "name": "createVehicle",
      "docs": [
        "Crea el perfil de un vehículo propiedad del firmante."
      ],
      "discriminator": [
        13,
        164,
        88,
        169,
        171,
        186,
        146,
        0
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "vehicle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  101,
                  104,
                  105,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "arg",
                "path": "vehicleId"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "vehicleId",
          "type": "string"
        }
      ]
    },
    {
      "name": "deleteEntry",
      "docs": [
        "Cierra la carga más reciente y devuelve el alquiler al propietario.",
        "",
        "Los `remaining_accounts` deben contener TODAS las demás cargas activas",
        "del vehículo para poder recalcular el último kilómetro restante."
      ],
      "discriminator": [
        227,
        198,
        83,
        191,
        70,
        23,
        194,
        58
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "vehicle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  101,
                  104,
                  105,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              }
            ]
          }
        },
        {
          "name": "entry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  102,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              },
              {
                "kind": "account",
                "path": "entry.sequence",
                "account": "fuelEntry"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "registerEntry",
      "docs": [
        "Registra una carga de combustible. El importe se calcula siempre en el programa."
      ],
      "discriminator": [
        198,
        25,
        1,
        183,
        73,
        219,
        215,
        14
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "vehicle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  101,
                  104,
                  105,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              }
            ]
          }
        },
        {
          "name": "entry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  102,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              },
              {
                "kind": "account",
                "path": "vehicle.entry_seq",
                "account": "vehicleProfile"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "odometerM",
          "type": "u64"
        },
        {
          "name": "litersMl",
          "type": "u64"
        },
        {
          "name": "priceMilli",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateEntry",
      "docs": [
        "Modifica litros, precio y/o kilómetro de una carga existente.",
        "",
        "Los `remaining_accounts` deben contener TODAS las demás cargas activas",
        "del vehículo. El programa exige que el número coincida con",
        "`VehicleProfile.active_entries - 1`, de modo que el cliente no pueda",
        "ocultar cargas para falsear el orden cronológico."
      ],
      "discriminator": [
        70,
        47,
        181,
        2,
        1,
        40,
        2,
        92
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true
        },
        {
          "name": "vehicle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  101,
                  104,
                  105,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              }
            ]
          }
        },
        {
          "name": "entry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  102,
                  117,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              },
              {
                "kind": "account",
                "path": "vehicle.vehicle_id",
                "account": "vehicleProfile"
              },
              {
                "kind": "account",
                "path": "entry.sequence",
                "account": "fuelEntry"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "odometerM",
          "type": "u64"
        },
        {
          "name": "litersMl",
          "type": "u64"
        },
        {
          "name": "priceMilli",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "fuelEntry",
      "discriminator": [
        131,
        150,
        213,
        220,
        83,
        147,
        25,
        199
      ]
    },
    {
      "name": "vehicleProfile",
      "discriminator": [
        24,
        18,
        130,
        61,
        243,
        113,
        231,
        214
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "emptyVehicleId",
      "msg": "El identificador del vehículo no puede estar vacío."
    },
    {
      "code": 6001,
      "name": "vehicleIdTooLong",
      "msg": "El identificador del vehículo excede 32 caracteres."
    },
    {
      "code": 6002,
      "name": "invalidLiters",
      "msg": "Los litros deben ser mayores que cero."
    },
    {
      "code": 6003,
      "name": "invalidPrice",
      "msg": "El precio por litro debe ser mayor que cero."
    },
    {
      "code": 6004,
      "name": "invalidOdometer",
      "msg": "El kilómetro debe ser mayor que cero y mayor que el último registrado."
    },
    {
      "code": 6005,
      "name": "unauthorized",
      "msg": "La wallet firmante no es la propietaria de la cuenta."
    },
    {
      "code": 6006,
      "name": "invalidVehicleRelation",
      "msg": "La carga no pertenece al perfil del vehículo indicado."
    },
    {
      "code": 6007,
      "name": "invalidEntrySet",
      "msg": "El conjunto de cargas entregado no coincide con el perfil."
    },
    {
      "code": 6008,
      "name": "chronologyViolation",
      "msg": "La modificación rompe el orden cronológico de las cargas."
    },
    {
      "code": 6009,
      "name": "entryNotLatest",
      "msg": "Solamente se puede eliminar la carga más reciente."
    },
    {
      "code": 6010,
      "name": "arithmeticOverflow",
      "msg": "Desbordamiento aritmético al calcular el importe."
    }
  ],
  "types": [
    {
      "name": "fuelEntry",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "vehicle",
            "type": "pubkey"
          },
          {
            "name": "sequence",
            "type": "u64"
          },
          {
            "name": "odometerM",
            "type": "u64"
          },
          {
            "name": "litersMl",
            "type": "u64"
          },
          {
            "name": "priceMilli",
            "type": "u64"
          },
          {
            "name": "totalMilli",
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "vehicleProfile",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "vehicleId",
            "type": "string"
          },
          {
            "name": "latestOdometerM",
            "docs": [
              "Último odómetro registrado, en metros."
            ],
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "entrySeq",
            "docs": [
              "Próximo número de secuencia (también semilla PDA de la siguiente carga)."
            ],
            "type": "u64"
          },
          {
            "name": "activeEntries",
            "docs": [
              "Cargas activas; se incrementa al registrar y se reduce al cerrar."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
