# Deployment Guide - SynthoraAI API Gateway

This comprehensive guide covers all deployment scenarios for the SynthoraAI API Gateway.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Local Development](#local-development)
- [Docker Deployment](#docker-deployment)
- [Kubernetes Deployment](#kubernetes-deployment)
- [Helm Deployment](#helm-deployment)
- [Cloud Deployments](#cloud-deployments)
- [Monitoring Setup](#monitoring-setup)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Software

- **Node.js** >= 18.0.0
- **npm** >= 9.0.0
- **Redis** >= 7.0
- **Docker** (for containerized deployment)
- **Kubernetes** >= 1.25 (for K8s deployment)
- **Helm** >= 3.0 (for Helm deployment)

### Required Environment Variables

```bash
# Core Configuration
NODE_ENV=production
PORT=8080
HOST=0.0.0.0

# Service URLs
BACKEND_URL=https://ai-content-curator-backend.vercel.app
CRAWLER_URL=https://ai-content-curator-crawler.vercel.app
NEWSLETTER_URL=https://ai-content-curator-newsletters.vercel.app

# JWT Configuration (MUST be 32+ characters in production)
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_EXPIRES_IN=24h

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS
ALLOWED_ORIGINS=https://synthoraai.vercel.app,https://www.synthoraai.com

# Monitoring
ENABLE_METRICS=true
OTEL_ENABLED=true
OTEL_ENDPOINT=http://jaeger-collector:4318/v1/traces
```

## Local Development

### 1. Clone and Install

```bash
git clone https://github.com/SynthoraAI/API-Gateway-Service.git
cd API-Gateway-Service
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your configuration
nano .env
```

### 3. Start Redis

```bash
# Using Docker
docker run -d --name redis -p 6379:6379 redis:7-alpine

# Or using Homebrew (macOS)
brew services start redis

# Or using apt (Ubuntu)
sudo apt install redis-server
sudo systemctl start redis
```

### 4. Run Development Server

```bash
npm run dev
```

The gateway will be available at http://localhost:8080

## Docker Deployment

### Build Image

```bash
docker build -t synthoraai/api-gateway:latest .
```

### Run with Docker Compose

```bash
docker-compose up -d
```

This starts:
- API Gateway on port 8080
- Redis on port 6379

### Run Standalone Container

```bash
docker run -d \
  --name api-gateway \
  -p 8080:8080 \
  --env-file .env \
  synthoraai/api-gateway:latest
```

## Kubernetes Deployment

### Using kubectl

#### 1. Create Namespace

```bash
kubectl apply -f k8s/namespace.yaml
```

#### 2. Configure Secrets

**IMPORTANT**: Update secrets before deploying!

```bash
# Edit the secret file
nano k8s/secret.yaml

# Apply secrets
kubectl apply -f k8s/secret.yaml
```

#### 3. Apply All Resources

```bash
kubectl apply -f k8s/
```

#### 4. Verify Deployment

```bash
# Check pods
kubectl get pods -n synthoraai

# Check services
kubectl get svc -n synthoraai

# Check logs
kubectl logs -n synthoraai -l app=api-gateway --tail=100 -f
```

### Using Kustomize

```bash
kubectl apply -k k8s/
```

## Helm Deployment

### 1. Install with Default Values

```bash
helm install api-gateway ./helm/api-gateway
```

### 2. Install with Custom Values

Create a `values-prod.yaml`:

```yaml
replicaCount: 5

image:
  repository: synthoraai/api-gateway
  tag: "v2.0.0"

ingress:
  enabled: true
  hosts:
    - host: api.synthoraai.com
      paths:
        - path: /
          pathType: Prefix

autoscaling:
  enabled: true
  minReplicas: 5
  maxReplicas: 50

resources:
  limits:
    cpu: 2000m
    memory: 1Gi
  requests:
    cpu: 500m
    memory: 512Mi

secrets:
  jwtSecret: "YOUR-PRODUCTION-JWT-SECRET-MIN-32-CHARS"
```

Deploy:

```bash
helm install api-gateway ./helm/api-gateway -f values-prod.yaml
```

### 3. Upgrade Deployment

```bash
helm upgrade api-gateway ./helm/api-gateway -f values-prod.yaml
```

### 4. Rollback

```bash
helm rollback api-gateway
```

## Cloud Deployments

### AWS EKS

#### 1. Create EKS Cluster

```bash
eksctl create cluster \
  --name synthoraai-prod \
  --region us-east-1 \
  --node-type t3.medium \
  --nodes 3 \
  --nodes-min 3 \
  --nodes-max 10 \
  --managed
```

#### 2. Configure kubectl

```bash
aws eks update-kubeconfig --region us-east-1 --name synthoraai-prod
```

#### 3. Install AWS Load Balancer Controller

```bash
# Add Helm repo
helm repo add eks https://aws.github.io/eks-charts

# Install controller
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=synthoraai-prod \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller
```

#### 4. Deploy Application

```bash
kubectl apply -f k8s/
```

### Google GKE

#### 1. Create GKE Cluster

```bash
gcloud container clusters create synthoraai-prod \
  --zone us-central1-a \
  --num-nodes 3 \
  --machine-type n1-standard-2 \
  --enable-autoscaling \
  --min-nodes 3 \
  --max-nodes 10
```

#### 2. Get Credentials

```bash
gcloud container clusters get-credentials synthoraai-prod --zone us-central1-a
```

#### 3. Deploy

```bash
kubectl apply -f k8s/
```

### Azure AKS

#### 1. Create AKS Cluster

```bash
az aks create \
  --resource-group synthoraai-rg \
  --name synthoraai-prod \
  --node-count 3 \
  --enable-addons monitoring \
  --generate-ssh-keys
```

#### 2. Get Credentials

```bash
az aks get-credentials --resource-group synthoraai-rg --name synthoraai-prod
```

#### 3. Deploy

```bash
kubectl apply -f k8s/
```

## Monitoring Setup

### Prometheus

#### 1. Install Prometheus Operator

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace
```

#### 2. Apply ServiceMonitor

```bash
kubectl apply -f k8s/servicemonitor.yaml
```

### Grafana

#### 1. Access Grafana

```bash
kubectl port-forward -n monitoring svc/prometheus-grafana 3000:80
```

Default credentials:
- Username: `admin`
- Password: `prom-operator`

#### 2. Import Dashboard

1. Login to Grafana
2. Go to Dashboards > Import
3. Upload `monitoring/grafana/dashboard.json`

### Jaeger (Distributed Tracing)

#### 1. Install Jaeger

```bash
kubectl create namespace observability
kubectl apply -n observability -f https://github.com/jaegertracing/jaeger-operator/releases/download/v1.51.0/jaeger-operator.yaml
```

#### 2. Deploy Jaeger Instance

```yaml
apiVersion: jaegertracing.io/v1
kind: Jaeger
metadata:
  name: jaeger
  namespace: observability
spec:
  strategy: production
  storage:
    type: elasticsearch
```

#### 3. Configure API Gateway

```bash
export OTEL_ENABLED=true
export OTEL_ENDPOINT=http://jaeger-collector.observability:4318/v1/traces
```

## Load Testing

### Run Load Tests

```bash
# Install tools
npm install -g k6 artillery

# Run tests
npm run test:load
```

### Performance Benchmarks

```bash
# Apache Bench
ab -n 10000 -c 100 http://localhost:8080/health

# wrk
wrk -t12 -c400 -d30s http://localhost:8080/health
```

## Security Best Practices

### 1. Secrets Management

**Use External Secrets Operator**:

```bash
helm repo add external-secrets https://charts.external-secrets.io
helm install external-secrets \
  external-secrets/external-secrets \
  -n external-secrets-system --create-namespace
```

### 2. Network Policies

Apply network policies to restrict traffic:

```bash
kubectl apply -f k8s/networkpolicy.yaml
```

### 3. Pod Security Standards

Enable Pod Security Standards:

```bash
kubectl label namespace synthoraai \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/warn=restricted
```

## Scaling

### Horizontal Pod Autoscaling

The HPA is configured to scale based on:
- CPU utilization (target: 70%)
- Memory utilization (target: 80%)
- Custom metrics (requests/second)

Monitor scaling:

```bash
kubectl get hpa -n synthoraai -w
```

### Vertical Pod Autoscaling

VPA is configured to automatically adjust resource requests/limits:

```bash
kubectl get vpa -n synthoraai
```

## Troubleshooting

### Check Pod Status

```bash
kubectl get pods -n synthoraai
kubectl describe pod <pod-name> -n synthoraai
kubectl logs <pod-name> -n synthoraai --tail=100 -f
```

### Check Service Endpoints

```bash
kubectl get endpoints -n synthoraai
```

### Test Internal Connectivity

```bash
kubectl run -it --rm debug --image=busybox --restart=Never -- sh
# Inside the pod:
wget -O- http://api-gateway-service/health
```

### Common Issues

#### Pod CrashLoopBackOff

```bash
# Check logs
kubectl logs <pod-name> -n synthoraai --previous

# Common causes:
# 1. Missing environment variables
# 2. Cannot connect to Redis
# 3. Invalid configuration
```

#### Service Unreachable

```bash
# Check service
kubectl get svc -n synthoraai
kubectl describe svc api-gateway-service -n synthoraai

# Check endpoints
kubectl get endpoints api-gateway-service -n synthoraai
```

#### High Memory Usage

```bash
# Check resource usage
kubectl top pods -n synthoraai

# Adjust limits in values.yaml or deployment
```

## Rollback Procedures

### Kubernetes

```bash
# View deployment history
kubectl rollout history deployment/api-gateway -n synthoraai

# Rollback to previous version
kubectl rollout undo deployment/api-gateway -n synthoraai

# Rollback to specific revision
kubectl rollout undo deployment/api-gateway -n synthoraai --to-revision=2
```

### Helm

```bash
# List releases
helm list -n synthoraai

# Rollback
helm rollback api-gateway -n synthoraai
```

## Maintenance

### Updating Configuration

```bash
# Update ConfigMap
kubectl edit configmap api-gateway-config -n synthoraai

# Restart pods to pick up changes
kubectl rollout restart deployment/api-gateway -n synthoraai
```

### Certificate Renewal

Certificates are automatically renewed by cert-manager. Monitor:

```bash
kubectl get certificates -n synthoraai
kubectl describe certificate api-gateway-tls -n synthoraai
```

## Support

For issues and support:
- **Email**: hoangson091104@gmail.com
- **GitHub Issues**: https://github.com/SynthoraAI/API-Gateway-Service/issues
- **Documentation**: https://docs.synthoraai.com
