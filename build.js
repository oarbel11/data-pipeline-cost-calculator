// Build: node build.js — generates /compare/* pages, catalog.json, engine.js, sitemap.xml and the Guides block in index.html.
// Everything is derived from the price catalog inside index.html, so prices stay in one place.
const fs = require('fs'), path = require('path');
const SITE = 'https://datapipecal.com';
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const engineSrc = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const m = { exports: {} }; new Function('module', engineSrc)(m);
const { CATALOG, compute, derive } = m.exports;
const TODAY = new Date().toISOString().slice(0, 10);

// Defaults mirror FIELDS in index.html.
const BASE = { tbDay: 1, retention: 90, compression: 3, copies: 1.5, rowBytes: 500, complexity: 'medium', streamPct: 0, runsDay: 24, steps: 10, taskMin: 3, connectors: 5,
  inv: 10000, sec: 5, mem: 0.5, curatedPct: 30, queryTb: 1, whHours: 8, egressGb: 50, xregionGb: 0, logsGb: 5, tables: 200, seats: 3, snowCredit: 3, sameCloud: false };
const DEF = { ingest: 'dms', stream: 'kinesis', storage: 's3std', compute: 'glue', scripts: 'lambda', orch: 'mwaas', wh: 'snowwh', net: 'aws', mon: 'cw', quality: 'dbttests', catalog: 'gluecat' };
const STACKS = {
  aws: DEF,
  gcp: { ingest: 'datastream', stream: 'pubsub', storage: 'gcsstd', compute: 'dataproc', scripts: 'cloudrun', orch: 'composer', wh: 'bqwh', net: 'gcp', mon: 'gcl', quality: 'dataplexdq', catalog: 'dataplexcat' },
  azure: { ingest: 'adf', stream: 'eventhubs', storage: 'azhot', compute: 'azdbx', scripts: 'azfunc', orch: 'adforch', wh: 'synsls', net: 'azure', mon: 'la', quality: 'purviewdq', catalog: 'purview' },
};
const SCEN = [['100 GB/day', { tbDay: 0.1 }], ['1 TB/day', { tbDay: 1 }], ['10 TB/day', { tbDay: 10 }]];
const D = 30.4;
const usd = (n, d = 0) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cat = id => CATALOG.find(c => c.id === id);
const opt = (layer, id) => cat(layer).options.find(o => o.id === id);
const short = c => c.label.replace(/^\d+\. /, '').replace(/ \(.*\)$/, '');
const costAt = (layer, id, over) => { const I = { ...BASE, ...over }; return opt(layer, id).cost(I, derive(I)); };

// Comparison pages. ids = options to show (in that layer); over = input overrides; linkOver = extra calculator params.
const PAGES = [
  { slug: 'aws-glue-vs-emr-serverless-cost', layer: 'compute', ids: ['glue', 'glue6', 'glueflex', 'emrsls', 'emrslsarm', 'emrod', 'emrspot', 'emreks', 'sparkk8s'],
    title: 'AWS Glue vs EMR Serverless vs EMR on EC2: Spark cost per month', h1: 'AWS Glue vs EMR Serverless vs EMR on EC2 — Spark cost compared',
    intro: 'Same Spark job, same data volume, priced on each AWS engine at US-East list prices. Glue bills DPU-hours (1 DPU = 4 vCPU), EMR Serverless bills vCPU- and GB-hours, EMR on EC2 adds a per-instance fee to the EC2 price.',
    faq: [['Is EMR Serverless cheaper than Glue?', 'At list price EMR Serverless (~$0.076 per vCPU-hour with 4 GB RAM) is cheaper than Glue 5.x ($0.11 per vCPU-hour) and about the same as Glue 6.0 ($0.077). Graviton EMR Serverless and EMR on Spot are cheaper still.'], ['When is Glue worth the premium?', 'When you want zero cluster management, the Glue Data Catalog integration and visual ETL, and your job volume is small enough that the ~40% premium over EMR Serverless is less than an engineer-day a month.']] },
  { slug: 'databricks-vs-snowflake-cost', layer: 'compute', ids: ['dbxjobs', 'dbxjobsspot', 'dbxsls', 'dbxldp', 'snowstd', 'snowent', 'snowdyn'], extra: { layer: 'wh', ids: ['dbxsql2xs', 'dbxsql', 'dbxsqlm', 'snowxs', 'snowsm', 'snowwh', 'snowentl'] },
    title: 'Databricks vs Snowflake cost: ETL compute and BI warehouse compared', h1: 'Databricks vs Snowflake — what each costs for ETL and for BI',
    intro: 'Databricks bills DBUs ($0.15 Jobs, $0.35 serverless, $0.70 SQL serverless on AWS Premium) plus EC2 for classic compute; Snowflake bills credits per warehouse-hour ($2 Standard, $3 Enterprise, $4 Business Critical). The first table prices scheduled transformation work, the second an 8-hour-a-day BI warehouse.',
    faq: [['Which is cheaper for scheduled ETL?', 'Databricks Jobs compute on Spot instances is usually the cheapest managed option; Snowflake Standard on an X-Small warehouse with auto-suspend is competitive for SQL-only transformations under ~1 TB/day.'], ['Which is cheaper for BI dashboards?', 'For 8 active hours a day, a Snowflake X-Small or Small warehouse ($2–4/hour) is cheaper than Databricks SQL Serverless Small (12 DBU × $0.70 = $8.40/hour); Databricks 2X-Small ($2.80/hour) closes most of the gap.']] },
  { slug: 'spark-cost-comparison-glue-emr-databricks-dataproc-fabric', layer: 'compute', ids: ['glue6', 'emrsls', 'emrspot', 'dbxjobs', 'dbxsls', 'dataproc', 'dataprocgce', 'dataflow', 'gkespark', 'synspark', 'fabric', 'azdbx'],
    title: 'Managed Spark cost comparison: Glue, EMR, Databricks, Dataproc, Fabric', h1: 'Managed Spark pricing compared across AWS, GCP and Azure',
    intro: 'One Spark workload priced on every managed engine. Costs are normalised to vCPU-hours derived from the data volume and transform complexity (medium = 15 GB per vCPU-hour).',
    faq: [['What is the cheapest managed Spark?', 'EMR on EC2 Spot is the cheapest at list price, followed by Dataproc Serverless ($0.06 per DCU-hour) and Databricks Jobs classic on Spot. Serverless offerings cost 20–60% more than Spot-backed clusters but remove idle time.'], ['How do Databricks DBUs translate to vCPU-hours?', 'An m5.xlarge (4 vCPU) emits about 0.69 DBU per hour on classic Jobs compute, so one vCPU-hour is roughly 0.17 DBU, or $0.026 at the $0.15 Jobs rate, plus the EC2 cost.']] },
  { slug: 'cheapest-data-lake-storage', layer: 'storage', ids: 'all', sort: true,
    title: 'Cheapest data lake storage in 2026: S3, GCS, Azure, R2, B2, Wasabi compared', h1: 'Cheapest object storage for a data lake — 30 options ranked',
    intro: 'Steady-state lake size is derived from ingest volume, compression (3×), copies (1.5×) and retention (90 days): 1 TB/day raw ≈ 46 TB stored. Prices include retrieval fees where the tier charges them, assuming new data is read back once.',
    faq: [['What is the cheapest hot object storage?', 'Backblaze B2 ($6.95/TB-month) and Wasabi ($7.99/TB-month, 1 TB minimum) are the cheapest hot tiers; Cloudflare R2 ($15/TB-month) is next and charges no egress. S3 Standard is $23/TB-month, GCS Standard $20, Azure Hot $20.80.'], ['Is Intelligent-Tiering worth it?', 'For data older than 30 days that is rarely read, yes: a 90-day lake blends to about $0.013/GB-month versus $0.023 for S3 Standard. The monitoring fee ($0.0025 per 1,000 objects) is negligible with 128 MB files.']] },
  { slug: 's3-vs-gcs-vs-azure-blob-cost', layer: 'storage', ids: ['s3std', 's3it', 's3lc', 's3ia', 's3gir', 'gcsstd', 'gcsauto', 'gcsnl', 'gcscl', 'azhot', 'azcool', 'azcold', 'azarch', 'onelake'],
    title: 'S3 vs Google Cloud Storage vs Azure Blob: storage cost per TB', h1: 'S3 vs GCS vs Azure Blob — data lake storage cost by tier',
    intro: 'The three hyperscalers priced tier by tier for the same lake. Hot tiers are within 15% of each other; the real savings come from lifecycle policies that move 30-day-old data to infrequent-access and 90-day-old data to archive-instant tiers.',
    faq: [['Which cloud has the cheapest hot storage?', 'GCS Standard at $0.020/GB-month, then Azure Blob Hot at $0.0208 and S3 Standard at $0.023 (tiered down to $0.021 above 500 TB).'], ['Which cold tier is cheapest?', 'Azure Blob Archive ($0.00099/GB-month) and GCS Archive ($0.0012) are the cheapest, but need 180/365-day minimums and hours to rehydrate. S3 Glacier Instant Retrieval, GCS Coldline and Azure Cold (~$0.004) keep millisecond access.']] },
  { slug: 's3-vs-cloudflare-r2-vs-backblaze-b2-vs-wasabi', layer: 'storage', ids: ['s3std', 's3ia', 'r2', 'b2', 'wasabi', 'hzobj', 'dospaces', 'minio'],
    title: 'S3 vs Cloudflare R2 vs Backblaze B2 vs Wasabi: object storage cost', h1: 'S3 vs R2 vs B2 vs Wasabi — when leaving the hyperscaler pays off',
    intro: 'Independent object stores undercut S3 by 35–70% on storage and most charge nothing for egress. The trade-off is latency and egress between them and your compute, so they shine for archives, shared datasets and anything downloaded by outsiders.',
    faq: [['Does R2 really have free egress?', 'Yes — Cloudflare R2 charges $0.015/GB-month for storage and $4.50 per million class-A operations, with no egress fees. Reading the same data out of S3 to the internet costs $0.09/GB.'], ['What is the catch with Wasabi?', 'A 1 TB minimum monthly charge, a 90-day minimum retention per object and a fair-use policy that expects monthly egress not to exceed stored volume.']] },
  { slug: 'fivetran-vs-airbyte-vs-estuary-pricing', layer: 'ingest', ids: ['fivetran', 'airbyte', 'airbyteoss', 'estuary', 'hevo', 'stitch', 'rivery', 'portable', 'meltano', 'dlt'],
    title: 'Fivetran vs Airbyte vs Estuary pricing at 100 GB, 1 TB and 10 TB per day', h1: 'Fivetran vs Airbyte vs Estuary vs Hevo vs Stitch — managed ingestion cost',
    intro: 'Managed ELT vendors price by rows (Fivetran MAR, Hevo events, Stitch rows) or by volume (Airbyte credits, Estuary per GB, Rivery RPU). At 500-byte rows 1 TB/day is 2.2 billion rows — row-priced tools become unaffordable long before volume-priced ones.',
    faq: [['Why is Fivetran so expensive at 1 TB/day?', 'Fivetran charges per Monthly Active Row. 1 TB/day of 500-byte rows is ~67 billion MAR a month; even at a negotiated $100 per million that is $6.7M. Fivetran fits sources that change a few million rows a month, not firehoses.'], ['What is the cheapest managed CDC?', 'Estuary Flow ($0.50/GB counted in and out) and the cloud-native options (AWS DMS Serverless, Snowpipe) are the cheapest managed paths; self-hosted Airbyte Core or Debezium are cheaper still if you can run them.']] },
  { slug: 'cdc-cost-dms-vs-datastream-vs-debezium', layer: 'ingest', ids: ['dms', 'datastream', 'debezium', 'estuary', 'snowpipe', 'lakeflow', 'mirroring', 'adf', 'fabricdf'],
    title: 'Change data capture cost: AWS DMS vs Google Datastream vs Debezium', h1: 'CDC cost — DMS vs Datastream vs Debezium vs Estuary vs Snowpipe',
    intro: 'Change-data-capture priced per GB of change volume. Google Datastream moved to $2.00/GiB tiered pricing, which makes it 10–20× dearer than DMS Serverless at the same volume; self-hosted Debezium costs a VM plus Kafka.',
    faq: [['How much does Google Datastream cost?', 'Datastream charges $2.00 per GiB of CDC data processed up to 2,500 GiB a month, $1.50 to 5,000, $1.20 to 10,000 and $0.80 above that. Backfill is free for the first 500 GiB then $0.40/GiB.'], ['Is Debezium free?', 'The software is free; you pay for a Kafka Connect worker (an m5.large is ~$70/month) and the Kafka cluster it writes to.']] },
  { slug: 'kinesis-vs-msk-vs-kafka-cost', layer: 'stream', ids: ['kinesis', 'kinesisadv', 'kinprov', 'firehose', 'msk', 'mskprov', 'kafkaec2', 'strimzi', 'confluent', 'confluentstd', 'warpstream', 'redpanda', 'aiven'], over: { streamPct: 100 },
    title: 'Kinesis vs MSK vs self-managed Kafka vs Confluent: streaming cost', h1: 'Kinesis vs MSK vs Kafka vs Confluent — streaming cost at 100 GB to 10 TB a day',
    intro: 'All ingest treated as real-time (100% streaming) with one consumer. Kinesis on-demand is pay-per-GB with no floor; MSK Serverless and Confluent carry hourly minimums; provisioned MSK and self-managed Kafka win once volume is steady.',
    faq: [['Is Kinesis cheaper than MSK?', 'Below ~50 GB/day Kinesis on-demand is cheaper because it has no hourly floor; above that MSK provisioned (3× kafka.m5.large ≈ $460/month) or Kinesis on-demand Advantage ($0.032/GB in) overtake it.'], ['What does Confluent Cloud Basic cost?', 'The first eCKU is free, data in/out is $0.05/GB and storage $0.08/GB-month; Standard clusters add $0.75 per eCKU-hour (~$385/month floor).']] },
  { slug: 'pubsub-vs-kinesis-vs-event-hubs-cost', layer: 'stream', ids: ['pubsub', 'gkafka', 'dataflowstream', 'kinesis', 'kinesisadv', 'flink', 'eventhubs', 'ehpremium', 'asa'], over: { streamPct: 100 },
    title: 'Google Pub/Sub vs Kinesis vs Azure Event Hubs cost comparison', h1: 'Pub/Sub vs Kinesis vs Event Hubs — the native streaming services compared',
    intro: 'Each cloud\'s native message bus plus its managed stream processor, priced for the same volume. Pub/Sub charges $40/TiB per publish and per delivery; Kinesis $0.08 in and $0.04 out per GB; Event Hubs Standard $0.03 per throughput-unit-hour plus $0.028 per million events.',
    faq: [['Which native streaming service is cheapest?', 'At 1 TB/day: Kinesis on-demand Advantage (~$1,500/month) and Event Hubs Premium (~$740/month for 2 PUs) are cheapest; Pub/Sub costs ~$2,400/month because publish and delivery are both billed.'], ['Do I need Flink or Dataflow as well?', 'Only for stateful processing (windows, joins). Simple landing to storage is covered by Firehose, Pub/Sub BigQuery subscriptions or Event Hubs Capture.']] },
  { slug: 'airflow-hosting-cost-mwaa-vs-composer-vs-astronomer-vs-self-hosted', layer: 'orch', ids: ['mwaamicro', 'mwaas', 'mwaam', 'mwaal', 'composer', 'composerm', 'astro', 'astrom', 'airflowec2', 'airflowfg', 'airflowgke', 'airflowaks'],
    title: 'Apache Airflow hosting cost: MWAA vs Cloud Composer vs Astronomer vs self-hosted', h1: 'What Airflow costs to run — MWAA vs Composer vs Astronomer vs self-hosted',
    intro: 'Orchestration cost is mostly a fixed environment fee, so volume barely matters: a small MWAA environment is ~$360/month before workers, Cloud Composer 3 small ~$90/month, Astronomer ~$255/month plus workers, and two t3.large VMs ~$135/month if you run it yourself.',
    faq: [['What is the cheapest managed Airflow?', 'Cloud Composer 3 small (~2 DCU × $0.06/hour ≈ $90/month) on GCP; on AWS the new mw1.micro at ~$0.29/hour (~$210/month). Astronomer\'s small deployment is $0.35/hour plus $0.13 per worker-hour.'], ['Is self-hosting Airflow worth it?', 'Two t3.large instances and a small Postgres cost ~$135/month, a third of MWAA Small, but you own upgrades, high availability and the 3 a.m. scheduler restart.']] },
  { slug: 'dagster-vs-prefect-vs-airflow-pricing', layer: 'orch', ids: ['dagster', 'dagsterst', 'dagsteross', 'prefect', 'prefectoss', 'mwaas', 'airflowec2', 'kestra', 'mage', 'temporal', 'orchestra'],
    title: 'Dagster+ vs Prefect Cloud vs Airflow: orchestration pricing compared', h1: 'Dagster vs Prefect vs Airflow vs Kestra vs Mage — orchestrator pricing',
    intro: 'Modern orchestrators price per step (Dagster+ credits), per seat (Prefect Team) or flat (Prefect Starter $100). With 24 runs × 10 tasks a day Dagster+ Solo is ~$300/month; the open-source versions cost a single VM.',
    faq: [['How much does Dagster+ cost?', 'Since May 2026 Dagster+ Solo is $10/month plus $0.04 per credit (one credit per step or asset materialisation) and Starter $100/month plus $0.035 per credit, with no included credits. 7,200 steps a month costs ~$300 on Solo.'], ['What does Prefect Cloud cost?', 'Hobby is free, Starter is $100/month flat for 3 users and 20 deployments, Team is $100 per user per month. Workers run on your own compute.']] },
  { slug: 'serverless-functions-cost-lambda-vs-cloud-run-vs-azure-functions', layer: 'scripts', ids: ['lambda', 'lambdaarm', 'cloudrun', 'cloudrunjobs', 'azfunc', 'azflex', 'aca', 'fargatew', 'modalfn', 'ec2small', 'hetzner', 'flyio'],
    title: 'AWS Lambda vs Cloud Run vs Azure Functions cost for data scripts', h1: 'Lambda vs Cloud Run vs Azure Functions — serverless cost for pipeline scripts',
    intro: 'Priced for 10,000 invocations a day at 5 seconds and 512 MB. At this scale every serverless platform costs a few dollars a month; the comparison matters once scripts run millions of times or stay warm all day.',
    faq: [['Is Lambda or Cloud Run cheaper?', 'For short bursty scripts they are within cents: Lambda Arm is $0.0000133 per GB-second, Cloud Run $0.000024 per vCPU-second plus $0.0000025 per GiB-second. Cloud Run wins when one instance handles many concurrent requests.'], ['When does an always-on VM beat serverless?', 'When CPU utilisation is steady above ~20%: a t4g.small ($12/month) or Hetzner CX23 (€5.49/month) runs unlimited cron for less than 1 million Lambda GB-seconds.']] },
  { slug: 'bigquery-vs-redshift-vs-snowflake-vs-databricks-sql-cost', layer: 'wh', ids: ['bqwh', 'bqed', 'rss4', 'rss', 'rsprov', 'snowxs', 'snowsm', 'snowwh', 'dbxsql2xs', 'dbxsql', 'none', 'fabricwh', 'synded'],
    title: 'BigQuery vs Redshift vs Snowflake vs Databricks SQL: warehouse cost', h1: 'BigQuery vs Redshift vs Snowflake vs Databricks SQL — BI warehouse cost',
    intro: 'A warehouse serving BI for 8 hours a day over 30% of the lake, scanning 1 TB a day. BigQuery on-demand bills per TiB scanned; Redshift Serverless per RPU-hour (4 RPU minimum, $1.50/hour); Snowflake per credit-hour; Databricks SQL Serverless per DBU.',
    faq: [['Which warehouse is cheapest for BI?', 'For 8 active hours a day Redshift Serverless at 4 RPU (~$370/month) and Snowflake Standard X-Small (~$490/month) are cheapest; BigQuery on-demand depends entirely on bytes scanned ($6.25/TiB).'], ['When should I move BigQuery from on-demand to slots?', 'When you scan more than roughly 1 TiB per active hour: 100 Standard slots cost $4/hour, the same as scanning 0.64 TiB on-demand.']] },
  { slug: 'athena-vs-bigquery-vs-synapse-serverless-cost-per-tb', layer: 'wh', ids: ['none', 'athenacap', 'bqwh', 'synsls', 'duckdblake', 'starburst', 'dremio', 'trino'],
    title: 'Athena vs BigQuery vs Synapse serverless: cost per TB scanned', h1: 'Pay-per-query engines — Athena vs BigQuery vs Synapse serverless vs DuckDB',
    intro: 'Scan-priced engines charge $5 per TB (Athena, Synapse serverless) or $6.25 per TiB (BigQuery). Flat-rate alternatives — Athena provisioned capacity, Trino on EKS, Starburst — win once you scan more than a few TB per active hour.',
    faq: [['How much does Athena cost per query?', '$5 per TB scanned with a 10 MB minimum per query. Converting to Parquet and partitioning typically cuts scanned bytes 5–10×.'], ['Is DuckDB on the lake a real alternative?', 'For ad-hoc analyst queries, yes: 4 vCPU of Fargate scanning ~0.5 GB/s costs about $0.11 per TB. It has no concurrency guarantees and no shared cache.']] },
  { slug: 'cheapest-analytics-database-clickhouse-motherduck-tinybird', layer: 'wh', ids: ['clickhouse', 'motherduck', 'tinybird', 'starburst', 'dremio', 'firebolt', 'singlestore', 'imply', 'startree', 'elasticserve', 'pinot', 'druid'],
    title: 'ClickHouse Cloud vs MotherDuck vs Tinybird vs Firebolt: analytics DB pricing', h1: 'Real-time analytics databases — ClickHouse, MotherDuck, Tinybird, Firebolt, Druid, Pinot',
    intro: 'Sub-second OLAP engines priced for 8 active hours a day. ClickHouse Cloud and MotherDuck scale to zero; Imply, StarTree and self-hosted Druid/Pinot run 24×7.',
    faq: [['How much does ClickHouse Cloud cost?', 'Scale tier compute is $0.298 per unit-hour (8 GiB RAM / 2 vCPU) and storage $25.30/TB-month compressed; Basic is $0.218 per unit-hour with a single replica.'], ['What is MotherDuck Pulse pricing?', '$0.60 per compute-unit-hour metered per query, plus $0.04/GB-month storage; the Lite plan includes 10 Pulse hours a month free.']] },
  { slug: 'cloud-egress-cost-aws-vs-gcp-vs-azure', layer: 'net', ids: 'all', over: { egressGb: 500 }, scen: [['50 GB/day', { egressGb: 50 }], ['500 GB/day', { egressGb: 500 }], ['5 TB/day', { egressGb: 5000 }]],
    title: 'Cloud egress cost compared: AWS vs GCP vs Azure vs Cloudflare R2', h1: 'Data egress pricing — AWS vs Google Cloud vs Azure (and how to pay nothing)',
    intro: 'Internet egress is the most-missed line in a pipeline budget. All three clouds give the first 100 GB a month free and then charge $0.087–0.12/GB, falling with volume; serving from Cloudflare R2 or Backblaze B2 removes the charge entirely.',
    faq: [['How much is AWS data transfer out?', 'First 100 GB a month free, then $0.09/GB up to 10 TB, $0.085 to 50 TB, $0.07 to 150 TB and $0.05 above. Cross-region is $0.02/GB and cross-AZ $0.01/GB each way.'], ['How do I avoid egress fees?', 'Keep consumers in-region, use VPC endpoints/PrivateLink for partners, put repeat downloads behind CloudFront (1 TB/month free) or host shared datasets on Cloudflare R2.']] },
  { slug: 'log-management-cost-cloudwatch-vs-datadog-vs-grafana', layer: 'mon', ids: 'all', scen: [['1 GB/day', { logsGb: 1 }], ['5 GB/day', { logsGb: 5 }], ['50 GB/day', { logsGb: 50 }]], sort: true,
    title: 'Log management cost: CloudWatch vs Datadog vs Grafana Cloud vs Splunk', h1: 'What pipeline logs cost — CloudWatch vs Datadog vs Grafana vs Elastic vs self-hosted Loki',
    intro: 'Log platforms price per GB ingested, per indexed event or per retained GB. Datadog\'s $1.70 per million indexed events dominates at small event sizes; CloudWatch Essentials, Grafana Cloud and Axiom are the cheap managed tiers; Loki on S3 is cheapest if you run it.',
    faq: [['How much does CloudWatch Logs cost?', '$0.50/GB ingested (Standard) or $0.25/GB (Essentials, formerly Infrequent Access), plus $0.03/GB-month storage; the first 5 GB a month are free.'], ['Why is Datadog so expensive for logs?', 'Ingest is only $0.10/GB but indexing is $1.70 per million events for 15 days. At 500 bytes per line, 5 GB/day is ~10 million events — about $500 a month in indexing. Flex Logs ($0.60 per million events-month) cuts that.']] },
  { slug: 'data-observability-tools-pricing-monte-carlo-soda-elementary', layer: 'quality', ids: 'all', scen: [['50 tables', { tables: 50 }], ['200 tables', { tables: 200 }], ['1,000 tables', { tables: 1000 }]], sort: true,
    title: 'Data observability tools pricing: Monte Carlo, Soda, Elementary, Metaplane, Bigeye', h1: 'Data quality & observability tool pricing — from free to six figures',
    intro: 'Most data-observability vendors sell annual contracts (Monte Carlo ~$54k/yr median, Bigeye from $75k, Elementary from $120k on AWS Marketplace), while Soda Team is $750/month and the cloud-native checks (Glue Data Quality, Dataplex, Snowflake DMFs) bill by compute-minute.',
    faq: [['How much does Monte Carlo cost?', 'Quote-only; AWS Marketplace lists a $50,000 starting 12-month contract and Vendr reports a $12,970–$112,520 range with a $53,688 median across 54 deals.'], ['Is there a free data quality tool?', 'dbt tests, Great Expectations Core and Soda\'s free plan cost nothing beyond the warehouse compute the checks consume.']] },
  { slug: 'data-catalog-pricing-atlan-collibra-alation-openmetadata', layer: 'catalog', ids: 'all', scen: [['50 tables', { tables: 50 }], ['200 tables', { tables: 200 }], ['1,000 tables', { tables: 1000 }]], sort: true,
    title: 'Data catalog pricing: Atlan vs Collibra vs Alation vs OpenMetadata vs Purview', h1: 'Data catalog & governance pricing — cloud-native, open source and enterprise',
    intro: 'Cloud-native catalogs (Glue Data Catalog, Dataplex, Unity Catalog, Snowflake Horizon) are effectively free; Microsoft Purview has a ~$13/day floor; open-source catalogs cost a few VMs; Atlan, Collibra and Alation are $50k–$580k-a-year contracts.',
    faq: [['How much does Atlan cost?', 'Quote-only; Vendr reports a $30,026–$183,232 annual range with a $50,420 median across 42 deals.'], ['What is the cheapest data catalog?', 'If you are on one cloud, its native catalog is free. Otherwise OpenMetadata self-hosted runs on two t3.large VMs plus RDS and OpenSearch for roughly $170 a month.']] },
  { slug: 'microsoft-fabric-vs-databricks-vs-synapse-cost', layer: 'compute', ids: ['fabric', 'fabricres', 'azdbx', 'synspark', 'hdinsight', 'adfflow', 'azbatch', 'acajobs'], extra: { layer: 'wh', ids: ['fabricwh', 'fabricwh4', 'synsls', 'synded', 'azsqlhs', 'dbxsql2xs'] },
    title: 'Microsoft Fabric vs Azure Databricks vs Synapse: cost comparison', h1: 'Microsoft Fabric vs Azure Databricks vs Synapse — Spark and warehouse cost on Azure',
    intro: 'Fabric bills one capacity ($0.18 per CU-hour pay-as-you-go, $0.107 reserved) shared by Spark, Warehouse and Power BI; Azure Databricks bills DBUs ($0.30 Jobs Premium) plus VMs; Synapse Spark pools are $0.138 per vCore-hour and dedicated SQL pools $1.51/hour per DW100c.',
    faq: [['Is Fabric cheaper than Databricks on Azure?', 'For Spark at list price Fabric pay-as-you-go (~$0.09 per vCore-hour) is below Azure Databricks Premium Jobs (~$0.10 per vCore-hour incl. VM) and reserved Fabric (~$0.054) is well below — but Fabric capacity bills while running whether or not jobs are using it.'], ['What does an F2 capacity cost?', '2 CU × $0.18 × 730 hours ≈ $263 a month pay-as-you-go, or $1,876 a year reserved. You can pause it.']] },
  { slug: 'data-pipeline-cost-1tb-per-day-aws-vs-gcp-vs-azure', kind: 'stack',
    title: 'What a 1 TB/day data pipeline costs on AWS vs GCP vs Azure (2026)', h1: 'A full 1 TB/day data pipeline priced on AWS, Google Cloud and Azure',
    intro: 'Eleven layers — CDC ingestion, S3/GCS/Blob lake, managed Spark, functions, managed Airflow, a BI warehouse 8 hours a day, egress, logs, data quality and catalog — using each cloud\'s mainstream native service at US list prices. Streaming is set to 0% (batch pipeline).',
    faq: [['Which cloud is cheapest for a data pipeline?', 'For this batch reference architecture GCP comes out cheapest, mainly because Cloud Composer and Dataproc Serverless are cheaper than MWAA and Glue, and Azure dearest because Datastream-equivalents and Log Analytics ($2.30/GB) are expensive; the ingestion and warehouse choices dominate, so swap them in the calculator for your case.'], ['What dominates the bill?', 'At 1 TB/day: the BI warehouse (8 active hours a day), ingestion if you use a row-priced SaaS, and orchestration\'s fixed environment fee. Storage is small (~$1,000/month for a 46 TB lake) and functions are negligible.']] },
];

const CSS = `:root{--bg:#f6f7fb;--card:#fff;--line:#e6e8ef;--ink:#0f172a;--mute:#5b6678;--a:#4f46e5;--g:#047857;--g2:#ecfdf5;--amb:#b45309;--amb2:#fef3c7}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 20px 64px}nav{font-size:13px;color:var(--mute);margin-bottom:18px}nav a{color:var(--a);text-decoration:none}
h1{font-size:30px;line-height:1.2;letter-spacing:-.02em;margin:0 0 12px}h2{font-size:19px;margin:34px 0 10px}p.lead{font-size:17px;color:#334155}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:18px 0}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--mute);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}tr.best td{background:var(--g2)}
.chip{display:inline-block;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:#eef2ff;color:var(--a);margin-left:4px}.chip.est{background:var(--amb2);color:var(--amb)}
.formula{font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#334155}
.tablewrap{overflow-x:auto}a.btn{display:inline-block;background:var(--a);color:#fff;text-decoration:none;border-radius:10px;padding:10px 16px;font-weight:600}
details{padding:10px 0;border-top:1px solid var(--line)}summary{cursor:pointer;font-weight:600}details p{color:#334155;margin:8px 0 0}
.sub{color:var(--mute);font-size:13px}footer{color:var(--mute);font-size:12px;margin-top:40px}ul.guides{columns:2;gap:24px;padding-left:18px}ul.guides li{margin:4px 0;break-inside:avoid}
@media(max-width:700px){ul.guides{columns:1}h1{font-size:24px}}`;

const chip = o => `<span class="chip">${o.cloud}</span>${o.vendor ? `<span class="chip">${o.vendor}</span>` : ''}${o.est ? '<span class="chip est">est.</span>' : ''}`;
const calcLink = (layer, id, over = {}) => { const p = new URLSearchParams(); for (const k in over) if (k !== 'sameCloud') p.set(k, over[k]); p.set('c.' + layer, id); return `${SITE}/#${p.toString()}`; };

function table(layer, ids, pg) {
  const c = cat(layer); const scen = pg.scen || SCEN; const over = pg.over || {};
  let rows = (ids === 'all' ? c.options : ids.map(id => opt(layer, id))).map(o => ({ o, cells: scen.map(([, s]) => costAt(layer, o.id, { ...over, ...s })), mid: costAt(layer, o.id, { ...over, ...scen[1][1] }) }));
  if (pg.sort) rows.sort((a, b) => a.mid.day - b.mid.day);
  const min = Math.min(...rows.map(r => r.mid.day).filter(d => d > 0));
  return `<div class="tablewrap"><table><thead><tr><th>${esc(short(c))} option</th>${scen.map(([n]) => `<th class="n">${n}<br><span style="font-weight:400;text-transform:none">per month</span></th>`).join('')}<th>How it's calculated (${scen[1][0]})</th></tr></thead><tbody>${rows.map(r => `<tr${r.mid.day === min ? ' class="best"' : ''}><td><a href="${calcLink(layer, r.o.id, { ...over, ...scen[1][1] })}">${esc(r.o.name)}</a>${chip(r.o)}</td>${r.cells.map(x => `<td class="n">${usd(x.day * D)}</td>`).join('')}<td class="formula">${esc(r.mid.calc)}</td></tr>`).join('')}</tbody></table></div>`;
}
function stackTable(pg) {
  const cols = Object.keys(STACKS);
  const res = cols.map(cl => compute(BASE, STACKS[cl], null));
  return `<div class="tablewrap"><table><thead><tr><th>Layer</th>${cols.map(c => `<th>${c.toUpperCase()}</th>`).join('')}</tr></thead><tbody>${CATALOG.map((c, i) => `<tr><td>${esc(short(c))}</td>${res.map((R, j) => `<td><div>${esc(R.lines[i].sel.o.name)}</div><b>${usd(R.lines[i].sel.day * D)}</b>/mo</td>`).join('')}</tr>`).join('')}<tr style="font-weight:700"><td>Total per month</td>${res.map(R => `<td>${usd(R.month)}</td>`).join('')}</tr></tbody></table></div>
  <p class="sub">Open in the calculator: ${cols.map(cl => `<a href="${SITE}/#${Object.entries(STACKS[cl]).filter(([k, v]) => v !== DEF[k]).map(([k, v]) => 'c.' + k + '=' + v).join('&') || 'tbDay=1'}">${cl.toUpperCase()} stack</a>`).join(' · ')}</p>`;
}
function page(pg) {
  const desc = pg.intro.replace(/<[^>]+>/g, '').slice(0, 155).replace(/\s+\S*$/, '') + '…';
  const url = `${SITE}/compare/${pg.slug}/`;
  const body = pg.kind === 'stack' ? stackTable(pg) : table(pg.layer, pg.ids, pg) + (pg.extra ? `<h2>${esc(short(cat(pg.extra.layer)))}</h2>` + table(pg.extra.layer, pg.extra.ids, pg) : '');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: pg.title, description: desc, url, dateModified: TODAY, datePublished: TODAY, author: { '@type': 'Person', name: 'Omer Arbel', url: 'https://github.com/oarbel11' }, publisher: { '@type': 'Organization', name: 'DataPipeCal', url: SITE + '/' }, mainEntityOfPage: url },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Data Pipeline Cost Calculator', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Cost guides', item: SITE + '/compare/' }, { '@type': 'ListItem', position: 3, name: pg.h1, item: url }] },
    { '@type': 'FAQPage', mainEntity: pg.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } ] };
  const related = PAGES.filter(p => p !== pg && (p.layer === pg.layer || p.kind === 'stack')).slice(0, 5);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pg.title)} | DataPipeCal</title>
<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="article"><meta property="og:site_name" content="DataPipeCal"><meta property="og:title" content="${esc(pg.title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/og.png"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${CSS}</style>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "e2b928c6a7f04e2babab98d6d07dcf56"}'></script><script>try{navigator.sendBeacon('https://mcp.datapipecal.com/hit',JSON.stringify({p:location.pathname,r:document.referrer}))}catch(e){}</script>
</head><body><main>
<nav><a href="/">Data Pipeline Cost Calculator</a> › <a href="/compare/">Cost guides</a></nav>
<article>
<h1>${esc(pg.h1)}</h1>
<p class="lead">${pg.intro}</p>
<p class="sub">US-East on-demand list prices, collected 18 Nov 2026 from vendor pricing pages (each option links to its source inside the calculator). <span class="chip est">est.</span> = quote-only or unrendered price. Green row = cheapest at ${(pg.scen || SCEN)[1][0]}. Click any option to open it pre-filled in the calculator.</p>
<div class="card">${body}</div>
<p><a class="btn" href="/#${pg.layer ? 'tbDay=1' : ''}">Price your own pipeline →</a></p>
<h2>Assumptions behind the numbers</h2>
<p>Inputs other than the ones varied in the table are the calculator defaults: 90-day retention, 3× compression, 1.5 copies stored, 500-byte rows, medium transform complexity (15 GB per vCPU-hour), 24 pipeline runs × 10 tasks a day, 10,000 function invocations a day, 30% of the lake in the warehouse, 1 TB scanned a day, 8 warehouse hours a day, 50 GB egress and 5 GB of logs a day, 200 tables, 3 seats, Snowflake Enterprise ($3/credit). A month is 30.4 days. No discounts, commitments or free tiers unless stated in the formula.</p>
<h2>Frequently asked questions</h2>
${pg.faq.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
<h2>Related guides</h2>
<ul>${related.map(p => `<li><a href="/compare/${p.slug}/">${esc(p.h1)}</a></li>`).join('')}</ul>
</article>
<footer>Built by <a href="https://github.com/oarbel11">Omer Arbel</a> · <a href="https://github.com/oarbel11/data-pipeline-cost-calculator">source</a> · prices updated 18 Nov 2026 · <a href="/llms.txt">for AI agents</a></footer>
</main></body></html>`;
}

// Write pages
const out = p => path.join(__dirname, p);
fs.mkdirSync(out('compare'), { recursive: true });
for (const pg of PAGES) { fs.mkdirSync(out('compare/' + pg.slug), { recursive: true }); fs.writeFileSync(out(`compare/${pg.slug}/index.html`), page(pg)); }
const hub = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Data pipeline cost guides: Spark, storage, streaming, warehouse, orchestration compared | DataPipeCal</title>
<meta name="description" content="${PAGES.length} side-by-side cost comparisons of data pipeline tools — Glue vs EMR, Databricks vs Snowflake, S3 vs R2, Kinesis vs Kafka, Airflow hosting, warehouses, egress, logs — at 100 GB, 1 TB and 10 TB per day."><link rel="canonical" href="${SITE}/compare/"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>${CSS}</style>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "e2b928c6a7f04e2babab98d6d07dcf56"}'></script><script>try{navigator.sendBeacon('https://mcp.datapipecal.com/hit',JSON.stringify({p:location.pathname,r:document.referrer}))}catch(e){}</script></head><body><main>
<nav><a href="/">Data Pipeline Cost Calculator</a> › Cost guides</nav><h1>Data pipeline cost guides</h1><p class="lead">Side-by-side prices for every layer of a data pipeline at 100 GB, 1 TB and 10 TB a day, generated from the same catalog as the <a href="/">calculator</a>.</p>
<div class="card"><ul class="guides">${PAGES.map(p => `<li><a href="/compare/${p.slug}/">${esc(p.h1)}</a></li>`).join('')}</ul></div>
<footer>Prices updated 18 Nov 2026 · <a href="/llms.txt">for AI agents</a></footer></main></body></html>`;
fs.writeFileSync(out('compare/index.html'), hub);

// Guides block inside index.html
const guides = `<!--GUIDES--><section class="card" id="guides" style="margin-top:28px"><h2>Cost guides</h2><p class="sub" style="margin:0 0 10px">Side-by-side comparisons at 100 GB, 1 TB and 10 TB a day, generated from this catalog.</p><ul class="guides">${PAGES.map(p => `<li><a href="/compare/${p.slug}/">${esc(p.h1)}</a></li>`).join('')}</ul><p class="sub" style="margin:10px 0 0"><a href="/compare/">All guides</a> · <a href="/llms.txt">For AI agents (MCP + JSON catalog)</a></p></section><!--/GUIDES-->`;
let idx = html.replace(/<!--GUIDES-->[\s\S]*?<!--\/GUIDES-->/, guides);
if (!idx.includes('ul.guides{')) idx = idx.replace('.foot-note{', 'ul.guides{columns:2;gap:24px;padding-left:18px;margin:0;font-size:14px}ul.guides li{margin:4px 0;break-inside:avoid}@media(max-width:700px){ul.guides{columns:1}}\n.foot-note{');
fs.writeFileSync(out('index.html'), idx);

// Machine-readable catalog + standalone engine for agents
const catalog = { generated: TODAY, prices_as_of: '2026-11-18', region: 'US-East on-demand list prices', site: SITE, calculator_url_format: SITE + '/#tbDay=<TB per day>&c.<layer>=<option id>&...', inputs: BASE,
  layers: CATALOG.map(c => ({ id: c.id, label: short(c), options: c.options.map(o => { const r = o.cost(BASE, derive(BASE)); return { id: o.id, name: o.name, cloud: o.cloud, vendor: o.vendor || null, kind: o.saas ? 'saas' : o.self ? 'self-hosted' : 'managed', estimate: !!o.est, source: o.src || null, tip: o.tip, usd_per_month_at_defaults: Math.round(r.day * D * 100) / 100, formula_at_defaults: r.calc, calculator_url: calcLink(c.id, o.id, { tbDay: 1 }) }; }) })) };
fs.writeFileSync(out('catalog.json'), JSON.stringify(catalog, null, 1));
fs.writeFileSync(out('engine.js'), `// DataPipeCal cost engine — generated from index.html by build.js. ES module, no dependencies.\n// Usage: import { estimate, CATALOG } from './engine.js'; estimate({ tbDay: 2 }, { compute: 'emrsls' })\nconst module = { exports: {} };\n${engineSrc}\nconst DEFAULTS = ${JSON.stringify(BASE)};\nconst DEFAULT_CHOICE = ${JSON.stringify(DEF)};\n/** estimate(inputs, choice, stack) -> { inputs, choice, usd_per_day, usd_per_month, lines:[{layer, option, usd_per_month, formula, cheaper:[...]}] } */\nexport function estimate(inputs = {}, choice = {}, stack = null) {\n  const I = { ...DEFAULTS, ...inputs }; const C = { ...DEFAULT_CHOICE, ...choice };\n  const R = compute(I, C, stack);\n  return { inputs: I, choice: C, usd_per_day: +R.day.toFixed(2), usd_per_month: +R.month.toFixed(2), potential_saving_per_month: +R.saveMonth.toFixed(2),\n    lines: R.lines.map(l => ({ layer: l.cat.id, layer_label: l.cat.label.replace(/^\\d+\\. /, ''), option: l.sel.o.id, option_name: l.sel.o.name, cloud: l.sel.o.cloud, estimate: !!l.sel.o.est, usd_per_day: +l.sel.day.toFixed(2), usd_per_month: +(l.sel.day * D).toFixed(2), formula: l.sel.calc, source: l.sel.o.src || null, tip: l.sel.o.tip,\n      cheaper_alternatives: l.cheaper.map(a => ({ option: a.o.id, option_name: a.o.name, cloud: a.o.cloud, usd_per_month: +(a.day * D).toFixed(2), saving_per_month: +((l.sel.day - a.day) * D).toFixed(2) })) })) };\n}\nexport { CATALOG, compute, derive, DEFAULTS, DEFAULT_CHOICE, D };\n`);

// Sitemap
const urls = [SITE + '/', SITE + '/compare/', ...PAGES.map(p => `${SITE}/compare/${p.slug}/`)];
fs.writeFileSync(out('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u, i) => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod><changefreq>monthly</changefreq><priority>${i === 0 ? '1.0' : i === 1 ? '0.8' : '0.7'}</priority></url>`).join('\n')}\n</urlset>\n`);
console.log(`built ${PAGES.length} compare pages, catalog.json (${catalog.layers.reduce((a, l) => a + l.options.length, 0)} options), engine.js, sitemap.xml`);
