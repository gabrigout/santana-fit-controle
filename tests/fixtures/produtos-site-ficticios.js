/*
  Santana Fit - dados do site
  BASE FICTÍCIA: todos os produtos, preços e fotos deste arquivo são de EXEMPLO (as fotos são imagens
  geradas, em assets/img/produtos/). Os dados reais da loja entram pelo painel de gestão.
  O catálogo real da loja antiga (Offstore) continua no histórico do Git (commit c30a191).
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
  "depoimentos": [],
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
      "id": "exemplo-conjunto-aurora",
      "nome": "Conjunto Aurora",
      "categoria": "Conjunto short",
      "preco": 59.9,
      "atacado": 54.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Conjunto de exemplo com short e top.",
      "fotos": [
        "exemplo-conjunto-aurora-1.webp",
        "exemplo-conjunto-aurora-2.webp"
      ],
      "destaque": true,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-conjunto-brisa",
      "nome": "Conjunto Brisa",
      "categoria": "Conjunto short",
      "preco": 64.9,
      "atacado": 59.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Conjunto de exemplo com short e regata.",
      "fotos": [
        "exemplo-conjunto-brisa-1.webp",
        "exemplo-conjunto-brisa-2.webp"
      ],
      "destaque": false,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-conjunto-celeste",
      "nome": "Conjunto Celeste",
      "categoria": "Conjunto legging",
      "preco": 79.9,
      "atacado": 74.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Conjunto de exemplo com legging e top.",
      "fotos": [
        "exemplo-conjunto-celeste-1.webp",
        "exemplo-conjunto-celeste-2.webp"
      ],
      "destaque": true,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-conjunto-dalia",
      "nome": "Conjunto Dália",
      "categoria": "Conjunto legging",
      "preco": 84.9,
      "atacado": 79.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Conjunto de exemplo com legging e top.",
      "fotos": [
        "exemplo-conjunto-dalia-1.webp"
      ],
      "destaque": false,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-camiseta-eva",
      "nome": "Camiseta Eva",
      "categoria": "Camisetas",
      "preco": 44.9,
      "atacado": 39.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Camiseta de exemplo.",
      "fotos": [
        "exemplo-camiseta-eva-1.webp"
      ],
      "destaque": false,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-camiseta-flora",
      "nome": "Camiseta Flora",
      "categoria": "Camisetas",
      "preco": 49.9,
      "atacado": 44.9,
      "tamanhos": [
        "P",
        "M",
        "G"
      ],
      "descricao": "Camiseta de exemplo em dryfit.",
      "fotos": [
        "exemplo-camiseta-flora-1.webp"
      ],
      "destaque": false,
      "tecido": "Dryfit"
    },
    {
      "id": "exemplo-macacao-gaia",
      "nome": "Macacão Gaia",
      "categoria": "Macacão longo",
      "preco": 89.9,
      "atacado": 84.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Macacão de exemplo.",
      "fotos": [
        "exemplo-macacao-gaia-1.webp",
        "exemplo-macacao-gaia-2.webp"
      ],
      "destaque": true,
      "tecido": "Poliamida"
    },
    {
      "id": "exemplo-calca-iris",
      "nome": "Calça Íris",
      "categoria": "Calça legging",
      "preco": 69.9,
      "atacado": 64.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Calça legging de exemplo.",
      "fotos": [
        "exemplo-calca-iris-1.webp"
      ],
      "destaque": false,
      "tecido": "Canelado"
    },
    {
      "id": "exemplo-jaqueta-jade",
      "nome": "Jaqueta Jade",
      "categoria": "Jaquetas",
      "preco": 74.9,
      "atacado": 69.9,
      "tamanhos": [
        "P",
        "M",
        "G"
      ],
      "descricao": "Jaqueta de exemplo.",
      "fotos": [
        "exemplo-jaqueta-jade-1.webp"
      ],
      "destaque": false,
      "tecido": "Dryfit"
    },
    {
      "id": "exemplo-short-luna",
      "nome": "Short Luna",
      "categoria": "Short",
      "preco": 39.9,
      "atacado": 34.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Short de exemplo.",
      "fotos": [
        "exemplo-short-luna-1.webp"
      ],
      "destaque": false,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-short-mare",
      "nome": "Short Maré",
      "categoria": "Short",
      "preco": 42.9,
      "atacado": 37.9,
      "tamanhos": [
        "M",
        "G"
      ],
      "descricao": "Short de exemplo para corrida.",
      "fotos": [
        "exemplo-short-mare-1.webp"
      ],
      "destaque": false,
      "tecido": "Tactel"
    },
    {
      "id": "exemplo-top-nara",
      "nome": "Top Nara",
      "categoria": "Top",
      "preco": 34.9,
      "atacado": 29.9,
      "tamanhos": [
        "Único"
      ],
      "descricao": "Top de exemplo.",
      "fotos": [
        "exemplo-top-nara-1.webp"
      ],
      "destaque": false,
      "tecido": "Suplex"
    },
    {
      "id": "exemplo-bodysplash-opala",
      "nome": "Body splash Opala",
      "categoria": "Perfumaria",
      "preco": 29.9,
      "atacado": 26.9,
      "tamanhos": [],
      "descricao": "Fragrância de exemplo. Body splash 200 ml.",
      "fotos": [
        "exemplo-bodysplash-opala-1.webp"
      ],
      "destaque": false
    }
  ]
};
