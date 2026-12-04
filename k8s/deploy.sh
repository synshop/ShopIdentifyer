#!/bin/bash
VERSION=0.4.8
docker build -t shopidentifyer:$VERSION .
sudo docker save shopidentifyer:$VERSION | sudo k3s ctr images import -
sed -i "s/image: shopidentifyer:.*/image: shopidentifyer:$VERSION/" k8s/deployment.yaml
kubectl apply -f k8s/deployment.yaml
kubectl -n shopidentifyer rollout status deploy/shopidentifyer
