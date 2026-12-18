# MEDLINK AI Lab

Laboratório independente de investigação e treino de modelos próprios para o MEDLINK Angola.

> Estado: fundação experimental. O modelo ainda não foi treinado com um corpus real. Não é um dispositivo médico nem um sistema de diagnóstico.

## Princípios
- O MEDLINK Brain começa com pesos aleatórios: não utiliza pesos de modelos comerciais ou APIs de IA externas.
- Código e ferramentas open-source são permitidos, sujeitos à revisão das respectivas licenças.
- Dados clínicos identificáveis, prontuários, dados de contas e conversas privadas não entram no treino.
- Só usar corpora com licença, proveniência e direitos de utilização documentados.
- Separar modelo de linguagem, conhecimento médico recuperado e regras de segurança clínica.
- Não ligar este laboratório à base de dados de produção nem à aplicação Android nesta fase.

## Estrutura
- medlink_brain/: tokenizer, Transformer causal, validação de dados e treino.
- configs/: configurações versionadas de experiências.
- data/manifests/: manifestos de proveniência; o exemplo está deliberadamente por aprovar.
- data/approved/: localização de corpora aprovados; os datasets não são versionados no Git.
- data/README.md: política de dados.
- tests/: testes unitários e smoke test de treino sintético em CPU.

## Requisitos
Python 3.11 ou 3.12. Instale PyTorch conforme CPU/CUDA e o ambiente de execução escolhido.

    python -m venv .venv
    source .venv/bin/activate
    pip install -e ".[dev]"

No Windows PowerShell, active com .venv\Scripts\Activate.ps1.

## Testes
    pytest
    ruff check .

A CI utiliza PyTorch CPU-only e executa um treino sintético mínimo, sem dados clínicos e sem GPU.

## Aprovação de datasets
Antes de usar qualquer corpus:
1. Coloque o ficheiro UTF-8 .txt em data/approved/.
2. Copie data/manifests/dataset.example.json para um manifesto próprio em data/manifests/.
3. Registe fonte, licença, data de aquisição, idiomas, SHA-256, direitos, análise de dados pessoais/clínicos e revisão humana.
4. Só depois de confirmar os direitos e de uma revisão documentada, marque rights_confirmed=true, personal_data=false, health_data=false, review_status=approved, e indique revisor e data.
5. Valide antes do treino:

    python -m medlink_brain.data_validation --manifest data/manifests/MEU_DATASET.json

A validação bloqueia manifestos pendentes, dados pessoais ou de saúde, caminhos fora de data/approved/, ficheiros não UTF-8 e divergências SHA-256. A validação automática não substitui análise jurídica, de licença, ética ou institucional.

## Avaliação e geração

Depois de produzir um checkpoint com um dataset aprovado, execute a avaliação no segmento final reservado do mesmo corpus:

    python -m medlink_brain.evaluation --checkpoint runs/brain-v0.1/checkpoint.pt --manifest data/manifests/MEU_DATASET.json --device cpu

O relatório apresenta cross-entropy, perplexidade e exactidão do próximo token. Estes indicadores medem previsão estatística no corpus; não medem conhecimento médico, segurança clínica ou capacidade de diagnóstico.

Para gerar uma continuação experimental:

    python -c "from medlink_brain.generation import load_checkpoint, generate_text; model, tokenizer, _ = load_checkpoint('runs/brain-v0.1/checkpoint.pt'); print(generate_text(model, tokenizer, 'MEDLINK Angola', max_new_tokens=120, temperature=0.8, top_k=40))"

A geração suporta temperatura, top-k e descodificação greedy para testes determinísticos. Texto gerado por pesos aleatórios ou treino pequeno pode ser incoerente e não deve ser usado para aconselhamento de saúde.

## Treino
    python -m medlink_brain.training --config configs/brain-v0.1.json --manifest data/manifests/MEU_DATASET.json --output runs/brain-v0.1 --device auto

Os checkpoints guardam configuração, parâmetros de treino, versões de software, hash do corpus e referência da revisão. Não guardam o texto bruto do corpus.

O treino real não começa automaticamente. Primeiro validar a proveniência, realizar smoke tests sintéticos e medir memória/tempo numa GPU cloud. Não contratar GPU nem iniciar custos sem autorização.

## API de inferência protegida

A API FastAPI exige o segredo de servidor `MEDLINK_API_TOKEN` em todas as rotas `/health` e `/complete`. O valor deve ser configurado apenas no ambiente privado do servidor e corresponder ao segredo `MEDLINK_BRAIN_API_KEY` guardado no Supabase MEDLINK. A API falha de forma fechada quando o token não está configurado. Nunca colocar este token no APK, em variáveis `EXPO_PUBLIC_*` ou no Git.

## Limitações
O protótipo é um modelo de investigação de próxima previsão de byte. Não é um chatbot instruído, não tem conhecimento médico validado, não diagnostica, não prescreve e não deve orientar decisões de saúde. Antes de qualquer piloto são necessários avaliação científica, revisão clínica, gestão de risco, segurança, privacidade e validação regulatória aplicável.

## Amostra controlada Portuguese-PD (quarentena)

A fonte candidata Portuguese-PD é histórica e não representa português angolano contemporâneo. O script de aquisição consulta apenas o endpoint de amostras do Hugging Face, com limites rígidos; não baixa os shards Parquet de vários GB.

    python -m medlink_brain.acquire_portuguese_pd_sample --output-dir data/quarantine/portuguese_pd --max-rows 100 --max-text-bytes 2000000

Limites máximos aceites pelo script: 500 registos e 2 MB de texto por execução. Os resultados são guardados em `data/quarantine/portuguese_pd/` e incluem texto candidato, fila de revisão, metadados e relatório SHA-256. A aquisição falha se o endpoint do dataset viewer estiver indisponível ou devolver erro. A amostra nunca é aprovada automaticamente e não pode ser usada no treino enquanto permanecer em quarentena.
