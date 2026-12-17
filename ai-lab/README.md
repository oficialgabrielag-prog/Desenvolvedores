# MEDLINK AI Lab

Laboratório independente de investigação e treino de modelos próprios para o MEDLINK Angola.

> Estado: fundação experimental. Nenhum modelo foi treinado ainda. Não é um dispositivo médico nem um sistema de diagnóstico.

## Princípios
- O MEDLINK Brain começa com pesos aleatórios: não utiliza pesos de modelos comerciais ou APIs de IA externas.
- Código e ferramentas open-source são permitidos, sujeitos à revisão das respectivas licenças.
- Dados clínicos identificáveis, prontuários e dados de utilizadores não entram no treino.
- Só usar corpora com licença, proveniência e direitos de utilização documentados.
- Separar modelo de linguagem, conhecimento médico recuperado e regras de segurança clínica.
- Não ligar este laboratório à base de dados de produção nem à aplicação Android nesta fase.

## Estrutura
- `medlink_brain/`: tokenizer e Transformer causal.
- `configs/`: configurações versionadas de experiências.
- `training/`: preparação e execução de treino.
- `data/README.md`: política de dados; os datasets não são versionados neste repositório.
- `tests/`: testes unitários.

## Requisitos
Python 3.11 ou 3.12. PyTorch é instalado separadamente conforme CPU/CUDA e a GPU cloud escolhida.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

No Windows PowerShell, active com `.venv\\Scripts\\Activate.ps1`.

## Testes
```bash
pytest
```

## Preparar corpus
Coloque apenas ficheiros de texto autorizados em `data/approved/`. Um corpus só pode ser usado quando tiver fonte, licença, data de aquisição, idioma e validação registados. Nunca colocar dados pessoais ou clínicos identificáveis.

## Treino inicial (GPU recomendada)
```bash
python -m medlink_brain.training --config configs/brain-v0.1.json --data data/approved/corpus.txt --output runs/brain-v0.1
```

O treino não começa automaticamente. Primeiro validar a proveniência dos dados, testar em CPU com um corpus minúsculo e medir memória/tempo numa GPU cloud. Não contratar GPU nem iniciar custos sem autorização.

## Limitações
O protótipo é um modelo de investigação de próxima previsão de byte. Não tem capacidade clínica validada, não diagnostica, não prescreve e não deve orientar decisões de saúde. Antes de qualquer piloto são necessários avaliação científica, revisão clínica, gestão de risco, segurança, privacidade e validação regulatória aplicável.
