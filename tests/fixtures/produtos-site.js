/*
  Santana Fit - dados do site
  Produtos, preços e fotos vêm da loja Offstore da Santana Fit (santanafit.offstore.me), em dez/2026.
  Para adicionar ou trocar um produto, edite a lista e coloque as fotos em assets/img/produtos/.
  "preco" é o valor de varejo; "atacado" vale a partir de 3 peças (pode misturar o catálogo).
  "cartaoOnlineAcrescimo": % a mais no cartão nas compras pelo site (cobre a taxa da InfinitePay,
  4,20% no crédito à vista do link de pagamento, plano 1 dia útil). O Pix fica no preço normal.
  Depois do "window.SANTANA =" o conteúdo precisa continuar sendo JSON válido (o servidor lê este arquivo).

  DEMONSTRAÇÃO
  Com "demonstracao: true", o site mostra endereço, e-mail e depoimentos de EXEMPLO (fictícios)
  e uma faixa avisando. Quando tiver os dados reais, troque-os e mude para "demonstracao: false".
*/
window.SANTANA = {
  "demonstracao": true,
  "whatsapp": "5591920081828",
  "atacadoMinimo": 3,
  "cartaoOnlineAcrescimo": 4.4,
  "loja": {
    "tipo": "Loja física com provador e entrega em Belém e regiões",
    "endereco": "Rua dos Exemplos, 123, Sala 4 · Marco · Belém-PA",
    "email": "contato@santanafit.com.br",
    "pagamento": "Pix ou cartão em até 12x pelo site, ou dinheiro na entrega"
  },
  "depoimentos": [
    {
      "nome": "Juliana",
      "texto": "O conjunto veste muito bem e não fica transparente no agachamento. Já comprei a segunda cor."
    },
    {
      "nome": "Renata",
      "texto": "Pedi pelo WhatsApp de manhã e recebi no mesmo dia. Atendimento super atencioso."
    },
    {
      "nome": "Camila",
      "texto": "Comprei no atacado para a minha loja e as peças chegaram todas revisadas. Recomendo."
    }
  ],
  "categorias": [
    "Conjunto short",
    "Conjunto legging",
    "Camisetas",
    "Macacão longo",
    "Calça legging",
    "Jaquetas",
    "Short",
    "Top",
    "Perfumaria"
  ],
  "produtos": [
    {
      "id": "conjunto-aliny",
      "nome": "Conjunto Aliny",
      "categoria": "Conjunto short",
      "preco": 44.99,
      "atacado": 39.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Short e top em suplex.",
      "fotos": ["conjunto-aliny-1.webp", "conjunto-aliny-3.webp"],
      "destaque": false
    },
    {
      "id": "conjunto-joy",
      "nome": "Conjunto Joy",
      "categoria": "Conjunto short",
      "preco": 61.99,
      "atacado": 56.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Conjunto de short e top em suplex.",
      "fotos": ["conjunto-joy-1.webp", "conjunto-joy-3.webp"],
      "destaque": true
    },
    {
      "id": "conjunto-lily",
      "nome": "Conjunto Lily",
      "categoria": "Conjunto short",
      "preco": 69.99,
      "atacado": 65.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Conjunto de short e regata em suplex.",
      "fotos": ["conjunto-lily-1.webp", "conjunto-lily-3.webp"],
      "destaque": false
    },
    {
      "id": "conjunto-marcia-bicolor",
      "nome": "Conjunto Márcia bicolor",
      "categoria": "Conjunto short",
      "preco": 66.99,
      "atacado": 61.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Conjunto bicolor em suplex grosso.",
      "fotos": ["conjunto-marcia-bicolor-1.webp", "conjunto-marcia-bicolor-3.webp"],
      "destaque": true
    },
    {
      "id": "conjunto-sandy",
      "nome": "Conjunto Sandy",
      "categoria": "Conjunto short",
      "preco": 66.99,
      "atacado": 61.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Conjunto com bojo, em suplex grosso.",
      "fotos": ["conjunto-sandy-1.webp", "conjunto-sandy-3.webp"],
      "destaque": false
    },
    {
      "id": "conjunto-legging-luciana",
      "nome": "Conjunto legging Luciana",
      "categoria": "Conjunto legging",
      "preco": 69.99,
      "atacado": 64.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Legging e top em suplex.",
      "fotos": ["conjunto-legging-luciana-1.webp", "conjunto-legging-luciana-3.webp"],
      "destaque": false
    },
    {
      "id": "conjunto-legging-vies",
      "nome": "Conjunto legging viés",
      "categoria": "Conjunto legging",
      "preco": 74.99,
      "atacado": 69.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Conjunto de legging e top com acabamento em viés, em suplex.",
      "fotos": ["conjunto-legging-vies-1.webp", "conjunto-legging-vies-3.webp"],
      "destaque": true
    },
    {
      "id": "camiseta",
      "nome": "Camiseta",
      "categoria": "Camisetas",
      "preco": 44.99,
      "atacado": 39.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Camiseta regata com bolso (modelo Taty), em suplex.",
      "fotos": ["camiseta-1.webp", "camiseta-3.webp"],
      "destaque": false
    },
    {
      "id": "camiseta-dryfit",
      "nome": "Camiseta Dryfit",
      "categoria": "Camisetas",
      "preco": 54.99,
      "atacado": 49.99,
      "tamanhos": [
        "P",
        "M",
        "G"
      ],
      "tecido": "Poliamida",
      "descricao": "Camisa dryfit importada, em poliamida.",
      "fotos": ["camiseta-dryfit-1.webp"],
      "destaque": false
    },
    {
      "id": "camiseta-suanny",
      "nome": "Camiseta Suanny",
      "categoria": "Camisetas",
      "preco": 39.99,
      "atacado": 35.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Camiseta em suplex.",
      "fotos": ["camiseta-suanny-1.webp", "camiseta-suanny-3.webp"],
      "destaque": false
    },
    {
      "id": "camiseta-tule",
      "nome": "Camiseta Tule",
      "categoria": "Camisetas",
      "preco": 34.99,
      "atacado": 31.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Tule",
      "descricao": "Camiseta em tule.",
      "fotos": ["camiseta-tule-1.webp", "camiseta-tule-3.webp"],
      "destaque": false
    },
    {
      "id": "macacao-flair-cris",
      "nome": "Macacão Flair Cris",
      "categoria": "Macacão longo",
      "preco": 79.99,
      "atacado": 74.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Poliamida",
      "descricao": "Macacão flair (pantalona) em poliamida.",
      "nota": "Somente na cor preta.",
      "fotos": ["macacao-flair-cris-1.webp"],
      "destaque": false
    },
    {
      "id": "macacao-kaila",
      "nome": "Macacão Kaila",
      "categoria": "Macacão longo",
      "preco": 59.99,
      "atacado": 54.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Poliamida",
      "descricao": "Macacão canelado importado, em poliamida.",
      "fotos": ["macacao-kaila-1.webp", "macacao-kaila-3.webp"],
      "destaque": false
    },
    {
      "id": "calca-legging-canelado",
      "nome": "Calça legging Canelado",
      "categoria": "Calça legging",
      "preco": 49.99,
      "atacado": 44.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Canelado",
      "descricao": "Legging canelada premium.",
      "fotos": ["calca-legging-canelado-1.webp", "calca-legging-canelado-3.webp"],
      "destaque": false
    },
    {
      "id": "jaqueta-fitness-gringa",
      "nome": "Jaqueta fitness gringa",
      "categoria": "Jaquetas",
      "preco": 49.99,
      "atacado": 44.99,
      "tamanhos": [
        "P",
        "M",
        "G"
      ],
      "tecido": "Dryfit",
      "descricao": "Jaqueta fitness em poliamida (tecido dryfit).",
      "fotos": ["jaqueta-fitness-gringa-1.webp"],
      "destaque": false
    },
    {
      "id": "short-duplos-corrida",
      "nome": "Short duplos corrida",
      "categoria": "Short",
      "preco": 45.99,
      "atacado": 44.99,
      "tamanhos": [
        "M",
        "G"
      ],
      "tecido": "Tactel e poliamida",
      "descricao": "Short duplo de corrida, em tactel e poliamida.",
      "fotos": ["short-duplos-corrida-1.webp", "short-duplos-corrida-3.webp"],
      "destaque": false
    },
    {
      "id": "short-pedal-yasmin",
      "nome": "Short pedal Yasmin",
      "categoria": "Short",
      "preco": 49.99,
      "atacado": 44.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Short pedal em suplex.",
      "fotos": ["short-pedal-yasmin-1.webp", "short-pedal-yasmin-3.webp"],
      "destaque": false
    },
    {
      "id": "short-pedal-plus",
      "nome": "Short pedal plus",
      "categoria": "Short",
      "preco": 45.99,
      "atacado": 39.99,
      "tamanhos": [
        "42 a 46"
      ],
      "tecido": "Suplex",
      "descricao": "Bermuda plus size com bolso (modelo Simone), em suplex.",
      "fotos": ["short-pedal-plus-1.webp", "short-pedal-plus-2.webp"],
      "destaque": false
    },
    {
      "id": "shortinho",
      "nome": "Shortinho",
      "categoria": "Short",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Shortinho em suplex.",
      "fotos": ["shortinho-1.webp"],
      "destaque": false
    },
    {
      "id": "top-cynthia",
      "nome": "Top Cynthia",
      "categoria": "Top",
      "preco": 38.99,
      "atacado": 34.99,
      "tamanhos": [
        "Único"
      ],
      "tecido": "Suplex",
      "descricao": "Top em suplex.",
      "fotos": ["top-cynthia-1.webp"],
      "destaque": false
    },
    {
      "id": "body-splash-belkit",
      "nome": "Body Splash belkit ousadia",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância sofisticada, suave, frutal e com glitter. Body splash 200 ml.",
      "fotos": ["body-splash-belkit-1.webp"],
      "destaque": false
    },
    {
      "id": "bodysplash-destemida",
      "nome": "Bodysplash belkit Destemida",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância sofisticada, suave, frutal e com glitter. Body splash 200 ml.",
      "fotos": ["bodysplash-destemida-1.webp"],
      "destaque": false
    },
    {
      "id": "bodysplash-belkit-cereja-e-avela",
      "nome": "Bodysplash belkit cereja e avelã",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância sofisticada, suave, frutal e com glitter. Body splash 200 ml.",
      "fotos": ["bodysplash-belkit-cereja-e-avela-1.webp"],
      "destaque": false
    },
    {
      "id": "bodysplash-webe-212",
      "nome": "Bodysplash we'be 212",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância sofisticada, moderna, discreta. Body splash 200 ml.",
      "fotos": ["bodysplash-webe-212-1.webp"],
      "destaque": false
    },
    {
      "id": "bodysplash-webe-velvet-secrets",
      "nome": "Bodysplash we'be Velvet Secrets",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância floral, sensual e marcante. Body splash 200 ml.",
      "fotos": ["bodysplash-webe-velvet-secrets-1.webp"],
      "destaque": false
    },
    {
      "id": "bodysplash-webe-jadore",
      "nome": "Bodysplash we'be j'adore",
      "categoria": "Perfumaria",
      "preco": 27.99,
      "atacado": 24.99,
      "tamanhos": [],
      "descricao": "Fragrância elegante, suave e minimalista. Body splash 200 ml.",
      "fotos": ["bodysplash-webe-jadore-1.webp"],
      "destaque": false
    }
  ]
};
